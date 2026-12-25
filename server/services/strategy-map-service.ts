// Builds a Strategy Map (shared/strategy-map.ts) from sources the app already
// has: the firm's own contacts, bills (Congress.gov + GovInfo), committee
// meetings (Congress.gov), stored agency releases, and Congress's own office
// directories. No model call, no paid source, no LegiStorm, and nothing is written.
import { and, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { db } from "../db";
import { contacts, governmentPressReleases, governmentPressSources } from "@shared/schema";
import { MEDIA_CHECKED, MEDIA_LIMITS, type MediaPerson } from "@shared/media-directory";
import { trackedBillLabel, trackedBillUrl } from "@shared/bill-label";
import {
  STAFF_HISTORY,
  billRef,
  limitsFor,
  matchesStory,
  matchesTopic,
  readIntent,
  readTopic,
  staffHistoryAllowed,
  strongWords,
  topicShare,
  type CheckStatus,
  type EvidenceRecord,
  type MapIntent,
  type MapNode,
  type MapRoute,
  type StrategyMap,
} from "@shared/strategy-map";
import { CongressAPI } from "./congress-api";
import { getCommitteeMeetings, type CommitteeMeetingSummary } from "./committee-meetings";
import { agencySlugsFor } from "./government-press-service";
import { reportersOn } from "./media-directory";
import { findOffices, SENATE_CONTACT_LIST, startOfficeLists } from "./office-directory";
import { getOnboarding } from "./onboarding-service";

export class StrategyMapError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const SOURCE_TIMEOUT_MS = 20_000;
/** Only when it has to wait for a bill's title. The page gives up at 60 seconds. */
const SAVED_NEWS_TIMEOUT_MS = 8_000;
const RELEASE_DAYS = 90;
const MAX_RECORDS = 3;

/** The Congress in session: terms turn over on January 3 of odd years. */
export function currentCongress(now = new Date()): number {
  const beforeTurnover = now.getUTCMonth() === 0 && now.getUTCDate() < 3;
  const year = now.getUTCFullYear() - (beforeTurnover ? 1 : 0);
  return Math.floor((year - 1789) / 2) + 1;
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

/** A source that fails or hangs is reported as unavailable, never as empty. */
async function load<T>(name: string, work: Promise<T>, ms = SOURCE_TIMEOUT_MS): Promise<Loaded<T>> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const value = await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), ms);
      }),
    ]);
    return { ok: true, value };
  } catch (e) {
    console.warn(`[strategy-map] ${name} unavailable: ${(e as Error)?.message}`);
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

type Member = Awaited<ReturnType<CongressAPI["getCurrentMembersCached"]>>[number];
type Bill = Awaited<ReturnType<CongressAPI["searchByKeyword"]>>[number];
type SponsoredBill = Pick<Bill, "congress" | "type" | "number" | "title" | "introducedDate" | "shortTitles">;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isName = (text: string, name: string) => new RegExp(`(?<![\\p{L}])${escapeRe(name)}(?![\\p{L}])`, "iu").test(text);
const TITLED = /\b(?:Rep(?:resentative)?|Sen(?:ator)?|Congress(?:wo)?man)\b\.?\s+(?=[A-Z])/;

/** Current members named in the objective: "Jane Doe", or a title and last name. */
function namedMembers(text: string, roster: Member[]): Member[] {
  const found = roster.filter((m) => {
    if (!m.lastName) return false;
    if (m.firstName && isName(text, `${m.firstName} ${m.lastName}`)) return true;
    const title = m.chamber === "Senate" ? "Sen(?:ator)?" : "(?:Rep(?:resentative)?|Congress(?:wo)?man)";
    return new RegExp(`\\b${title}\\b\\.?\\s+${escapeRe(m.lastName)}(?![\\p{L}])`, "iu").test(text);
  });
  const inState = found.filter((m) => m.state && isName(text, m.state));
  return inState.length ? inState : found;
}

const memberName = (m: Member) => `${m.chamber === "Senate" ? "Sen." : "Rep."} ${m.firstName} ${m.lastName}`;

const node = (id: string, title: string, subtitle: string, status: CheckStatus, summary: string, records: EvidenceRecord[] = []): MapNode => ({
  id,
  title,
  subtitle,
  status,
  summary,
  records,
});

type Titled = Pick<Bill, "title" | "shortTitles">;
const shortTitles = (b: Titled) => (b.shortTitles ?? "").split(";").filter((t) => t.trim());
/** One copy of each bill, keeping the short titles from every copy: printed versions carry different ones. */
const oneEach = (list: Bill[]): Bill[] => {
  const byBill = new Map<string, Bill>();
  for (const b of list) {
    const k = `${b.type}${b.number}`.toUpperCase();
    const first = byBill.get(k);
    byBill.set(k, first ? { ...first, shortTitles: Array.from(new Set([...shortTitles(first), ...shortTitles(b)].map((t) => t.trim()))).join("; ") || undefined } : b);
  }
  return Array.from(byBill.values());
};
/** By official title, or by one short title that covers the whole topic. */
const onTopic = (topic: string[], b: Titled) => matchesTopic(topic, b.title ?? "") || shortTitles(b).some((t) => topicShare(topic, t) === 1);

const isNamed = (topic: string[], b: Bill) => new RegExp(`(?:^|;)\\s*(?:the )?${escapeRe(topic.join(" "))} act\\b`, "i").test(`${b.title};${b.shortTitles ?? ""}`);

/** Bills whose title covers at least half the topic, closest first. */
const closest = <T extends Titled>(topic: string[], list: T[]): T[] =>
  list
    .map((b) => ({ b, share: Math.max(...[b.title ?? "", ...shortTitles(b)].map((t) => topicShare(topic, t))) }))
    .filter((x) => x.share >= 0.5)
    .sort((x, y) => y.share - x.share)
    .map((x) => x.b);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DOWN = "didn't answer just now, so this is not a \"nothing found\". Map it again in a few minutes.";

/** An official page we point to but don't read. No date: we don't know when it last changed. */
const pointer = (title: string, url: string, source: string): EvidenceRecord => ({ title, url, source, date: null, dateLabel: "Not read here" });
const HOUSE_CALENDAR = pointer("House legislative activity and floor schedule", "https://www.house.gov/legislative-activity", "House.gov");
const SENATE_CALENDAR = pointer("Senate hearings and meetings", "https://www.senate.gov/committees/hearings_meetings.htm", "Senate.gov");
const SENATE_FLOOR = pointer("Senate floor activity", "https://www.senate.gov/legislative/floor_activity_pail.htm", "Senate.gov");
const HOUSE_OFFICES = pointer("House office directory", "https://www.house.gov/representatives", "House.gov");
const SENATE_OFFICES = pointer("Senate office directory", "https://www.senate.gov/senators/senators-contact.htm", "Senate.gov");

type Release = { title: string; url: string; summary: string | null; publishedAt: Date | null; agency: string };

async function recentReleases(agencies: string[]): Promise<Release[]> {
  const slugs = agencySlugsFor(agencies);
  const rows = await db
    .select({
      title: governmentPressReleases.title,
      url: governmentPressReleases.url,
      summary: governmentPressReleases.summary,
      publishedAt: governmentPressReleases.publishedAt,
      slug: governmentPressReleases.departmentSlug,
      agency: governmentPressSources.departmentName,
    })
    .from(governmentPressReleases)
    .leftJoin(governmentPressSources, eq(governmentPressSources.id, governmentPressReleases.sourceId))
    .where(
      and(
        isNotNull(governmentPressReleases.publishedAt),
        gte(governmentPressReleases.publishedAt, new Date(Date.now() - RELEASE_DAYS * 86_400_000)),
        // Same rule as the Press page: the firm's agencies, or all if it follows none.
        ...(slugs.length ? [inArray(governmentPressReleases.departmentSlug, slugs)] : []),
      ),
    )
    .orderBy(desc(governmentPressReleases.publishedAt))
    .limit(1000);
  return rows.map((r) => ({ ...r, agency: r.agency ?? r.slug.toUpperCase() }));
}

export async function buildStrategyMap(input: {
  /** The signed-in user's firm, from the session. Never from the request. */
  clientId: string;
  objective: string;
  intent?: MapIntent;
  firmClientId?: string | null;
}): Promise<StrategyMap> {
  const { clientId, objective } = input;
  const [setup, firmContacts] = await Promise.all([
    getOnboarding(clientId),
    // Names, roles and dates only: no email, phone, party or notes.
    db
      .select({
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        title: contacts.title,
        organization: contacts.organization,
        updatedAt: contacts.updatedAt,
      })
      .from(contacts)
      .where(eq(contacts.clientId, clientId))
      .orderBy(desc(contacts.updatedAt)),
  ]);
  const forClient = input.firmClientId ? setup.clients.find((c) => c.id === input.firmClientId) : null;
  if (input.firmClientId && !forClient) throw new StrategyMapError(404, "That client isn't on your firm's list.");
  const firmName = setup.firmName ?? "Your office";
  const workspace = { name: forClient?.name ?? firmName, firmClientId: forClient?.id ?? null };

  const intent = input.intent ?? readIntent(objective);
  const apiKey = process.env.CONGRESS_API_KEY;
  const api = apiKey ? new CongressAPI(apiKey) : null;
  const congress = currentCongress();
  const wantsOffices = intent === "introduction" || intent === "release";
  if (wantsOffices) startOfficeLists();

  const roster = await load(
    "member list",
    (async () => {
      if (!api) throw new Error("no key");
      const list = await api.getRoster();
      if (list.members.length === 0) throw new Error("empty list");
      return list;
    })(),
  );
  const members = roster.ok ? namedMembers(objective, roster.value.members) : [];
  // With part of the list missing, "not on it" proves nothing.
  const rosterComplete = roster.ok && roster.value.complete;
  const target = members.length === 1 ? members[0] : null;

  // The firm's, its clients' and its contacts' names never leave the server.
  const topic = readTopic(objective, [
    firmName,
    ...setup.clients.map((c) => c.name),
    ...firmContacts.map((c) => `${c.firstName} ${c.lastName}`),
    ...members.flatMap((m) => [`${m.firstName} ${m.lastName}`, m.lastName, m.state].filter((n): n is string => !!n)),
  ], true);
  const bill = billRef(objective);
  if (topic.length === 0 && !bill) {
    throw new StrategyMapError(422, "Add what it's about, such as a policy area or a bill number, so there is something to look up.");
  }
  const search = bill ?? topic.join(" ");

  const sourceErrors = new Set<string>();
  // Every search sent out, so the page can say exactly what left the app.
  const asked = new Set<string>([search]);
  // Once the sources are in (or given up on), nothing more may be sent.
  let closed = false;
  // The firm's own saved stories: no outside source sees this. Read beside the
  // official sources, so it adds no wait of its own.
  const early = topic.length ? load("saved news", reportersOn(clientId, topic)) : null;
  const [bills, meetings, releases, official, ownBills] = await Promise.all([
    load(
      "bills",
      (async () => {
        if (!api) throw new Error("no key");
        const ask = (words: string) => {
          asked.add(words);
          return api.searchByKeyword(words, congress, 12, (s) => sourceErrors.add(s));
        };
        let list = await ask(search);
        // "permitting reform": every other bill is a "reform", so look again for the subject alone.
        const subject = strongWords(topic).join(" ");
        if (!closed && !bill && subject !== search && !list.some((b) => onTopic(topic, b))) list = oneEach([...list, ...(await ask(subject))]);
        // Nothing came back and a source failed: unknown, not empty.
        if (list.length === 0 && sourceErrors.size > 0) throw new Error(`${Array.from(sourceErrors).join(", ")} failed`);
        return list;
      })(),
    ),
    load(
      "committee meetings",
      (async () => {
        if (!apiKey) throw new Error("no key");
        const both = await Promise.all(["house", "senate"].map((chamber) => getCommitteeMeetings({ apiKey, chamber, congress, limit: 40 })));
        return { list: both.flatMap((b) => b.meetings), stale: both.some((b) => b.stale) };
      })(),
    ),
    load("agency releases", recentReleases(setup.profile?.relevantAgencies ?? [])),
    // Phone and address are left out; only the office's own website is used.
    target && api ? load("member page", api.getMemberDetails(target.bioguideId)) : Promise.resolve<Loaded<null>>({ ok: true, value: null }),
    // The named member's own bills this Congress, for the routes that show them.
    // The topic isn't sent: we match the list here.
    target && api && wantsOffices
      ? load("member bills", api.getMemberBills(target.bioguideId, 250).then((r) => (r.sponsoredLegislation ?? []).filter((b) => b.congress === congress && b.type && b.title)))
      : Promise.resolve<Loaded<SponsoredBill[]>>({ ok: true, value: [] }),
  ]);

  closed = true;

  const byTitle = !bills.ok
    ? []
    : bill
      ? bills.value.filter((b) => `${b.type}${b.number}`.toUpperCase() === bill)
      : // Official titles first, then bills better known by a short title.
        // A bill that goes by exactly these words ("PERMIT Act") leads.
        bills.value
          .map((b) => ({ b, rank: isNamed(topic, b) ? 0 : matchesTopic(topic, b.title ?? "") ? 1 : onTopic(topic, b) ? 2 : 3 }))
          .filter((x) => x.rank < 3)
          .sort((x, y) => x.rank - y.rank)
          .map((x) => x.b);
  // No title covers the topic: show what the full-text search returned whose
  // title covers at least half of it, and say that is all it is.
  const partly = byTitle.length === 0 && !bill && bills.ok ? closest(topic, bills.value) : [];
  const loose = partly.length > 0;
  const matchedBills = loose ? partly : byTitle;
  // Only a bill number was given: its own title says what to look for elsewhere.
  const words = topic.length ? topic : readTopic(matchedBills[0]?.title ?? "");
  const press = await (early ?? load("saved news", reportersOn(clientId, words), SAVED_NEWS_TIMEOUT_MS));
  // A partly failed search can show what it found, but not that nothing exists.
  const billsComplete = bills.ok && sourceErrors.size === 0;
  const searched = `Official sources were searched only for ${Array.from(asked).map((q) => `"${q}"`).join(" and ")}.`;

  const topicLabel = [bill?.replace(/^([A-Z]+)(\d+)$/, "$1 $2"), topic.join(" ")].filter(Boolean).join(" · ");
  const about = words.length ? `"${words.join(" ")}"` : topicLabel;

  // ── Bills ───────────────────────────────────────────────────────────────
  const billLink = (b: Pick<Bill, "congress" | "type" | "number">) => {
    const ref = { congress: b.congress, billType: b.type, billNumber: Number(b.number), jurisdiction: "US" };
    return { label: trackedBillLabel(ref), url: trackedBillUrl(ref) };
  };
  const partial = sourceErrors.size > 0 ? ` ${Array.from(sourceErrors).join(" and ")} only partly answered, so some may be missing.` : "";
  const billsNode = (id: string): MapNode => {
    if (matchedBills.length === 0 && !billsComplete) return node(id, "Matching bills", "Source unavailable", "unavailable", `Congress.gov or GovInfo ${DOWN}`);
    if (matchedBills.length === 0)
      return node(id, "Matching bills", "None found", "missing", `No bill title in the ${congress}th Congress matches ${bill ? topicLabel : about}.`);
    return node(
      id,
      "Matching bills",
      loose ? `${matchedBills.length} partly on topic` : `${matchedBills.length} by title`,
      "found",
      loose
        ? `No bill title covers all of ${about}. ${matchedBills.length === 1 ? "This one covers" : "These cover"} part of it, from a search of bill text. Read each one before you rely on it.${partial}`
        : `${plural(matchedBills.length, "bill")} in the ${congress}th Congress ${matchedBills.length === 1 ? "matches" : "match"}. Check that ${matchedBills.length === 1 ? "it is the one" : "they are the ones"} you mean.${partial}`,
      matchedBills.slice(0, MAX_RECORDS).map((b) => ({
        title: `${billLink(b).label}: ${b.title}`,
        detail: b.sponsors?.[0]?.fullName ? `Sponsor: ${b.sponsors[0].fullName}` : undefined,
        source: "Congress.gov",
        url: billLink(b).url,
        date: b.introducedDate ?? null,
        dateLabel: "Introduced",
      })),
    );
  };
  const lastActionNode = (id: string): MapNode => {
    const acted = matchedBills
      .filter((b) => b.latestAction?.text)
      .sort((a, b) => (b.latestAction!.actionDate ?? "").localeCompare(a.latestAction!.actionDate ?? ""));
    if (acted.length === 0 && !billsComplete) return node(id, "Latest official action", "Source unavailable", "unavailable", `Congress.gov or GovInfo ${DOWN}`);
    if (acted.length === 0) return node(id, "Latest official action", "None found", "missing", "No recorded action, because no bill title matched.");
    return node(
      id,
      "Latest official action",
      "What already happened",
      "found",
      "The most recent recorded steps. They show what happened, not what comes next.",
      acted.slice(0, MAX_RECORDS).map((b) => ({
        title: b.latestAction!.text,
        detail: billLink(b).label,
        source: "Congress.gov",
        url: billLink(b).url,
        date: b.latestAction!.actionDate ?? null,
        dateLabel: "Action",
      })),
    );
  };

  // Offices with a public record on the topic: sponsors of matching bills who
  // are still on the official list of current members.
  const current = new Set(roster.ok ? roster.value.members.map((m) => m.bioguideId) : []);
  const sponsorRecords: EvidenceRecord[] = [];
  const sponsors: { id: string; reason: string; source: EvidenceRecord }[] = [];
  const seenSponsor = new Set<string>();
  // A busy member's list can run past one page, so their bills from the search count too.
  const own: SponsoredBill[] = !target ? [] : [...(bills.ok ? bills.value : []).filter((b) => b.sponsors?.[0]?.bioguideId === target.bioguideId), ...(ownBills.ok ? ownBills.value : [])].filter((b, i, all) => all.findIndex((x) => x.type === b.type && Number(x.number) === Number(b.number)) === i);
  const ownMatches = own.filter((b) => (bill ? `${b.type}${b.number}`.toUpperCase() === bill : onTopic(topic, b)));
  const ownPartly = ownMatches.length === 0 && !bill ? closest(topic, own) : [];
  if (target) {
    for (const b of ownMatches.length ? ownMatches : ownPartly) {
      sponsorRecords.push({
        title: `${billLink(b).label}: ${b.title}`,
        detail: `Sponsored by ${memberName(target)}`,
        source: "Congress.gov",
        url: billLink(b).url,
        date: b.introducedDate ?? null,
        dateLabel: "Introduced",
      });
    }
  }
  for (const b of target ? [] : matchedBills) {
    const s = b.sponsors?.[0];
    if (!s || !current.has(s.bioguideId) || seenSponsor.has(s.bioguideId)) continue;
    seenSponsor.add(s.bioguideId);
    sponsors.push({
      id: s.bioguideId,
      reason: `Sponsor of ${billLink(b).label}: ${b.title}`,
      source: { title: "Sponsor", source: "Congress.gov", url: billLink(b).url, date: b.introducedDate ?? null, dateLabel: "Introduced" },
    });
    sponsorRecords.push({
      title: s.fullName,
      detail: `Sponsor of ${billLink(b).label}: ${b.title}`,
      source: "Congress.gov",
      url: billLink(b).url,
      date: b.introducedDate ?? null,
      dateLabel: "Introduced",
    });
  }
  const website = official.ok && /^https?:\/\//.test(official.value?.website ?? "") ? official.value!.website!.replace(/^http:/, "https:") : null;
  const officePages = target
    ? website
      ? [pointer(`${memberName(target)}: official website`, website, "Listed on Congress.gov")]
      : [target.chamber === "Senate" ? SENATE_OFFICES : HOUSE_OFFICES]
    : [HOUSE_OFFICES, SENATE_OFFICES];

  // Named offices with a phone or contact page. Read from the House Clerk,
  // House.gov and Senate.gov, so they still show when Congress.gov is down.
  const found = wantsOffices
    ? await load(
        "office directories",
        findOffices({
          subject: topic.length ? topic.join(" ") : (matchedBills[0]?.title ?? ""),
          congress,
          named: target ? { id: target.bioguideId } : null,
          sponsors: sponsors.slice(0, MAX_RECORDS),
          partly: loose,
        }),
      )
    : null;
  const contactList = found?.ok ? found.value : null;
  const offices = target ? [] : (contactList?.offices ?? []);
  const sponsorsDown = !billsComplete || !rosterComplete;

  const officesNode = (id: string, title: string): MapNode => {
    const list = contactList!;
    if (offices.length === 0)
      return node(
        id,
        title,
        "Committees that cover this",
        "reference",
        "We couldn't read the official office lists just now, so no names are shown. These committees cover the topic: their own sites list current members and how to reach them.",
        list.committees.map((c) => pointer(c.name, c.site, "Official committee site")),
      );
    return node(
      id,
      title,
      plural(offices.length, "named office"),
      "found",
      `${list.basis}${sponsorsDown ? " Congress.gov didn't fully answer just now, so sponsors of matching bills may be missing." : ""} Which staff member covers the issue isn't published here: ask the office.`,
      offices.map((o) => ({ ...o.sources[0], title: o.name, detail: [o.role, o.phone].filter(Boolean).join(" · ") })),
    );
  };
  const policyStaffNode = (id: string, title = "Policy staff"): MapNode => {
    // Lists down but bills up: the sponsors below are still evidence.
    if (!target && contactList && (offices.length || sponsorRecords.length === 0)) return officesNode(id, title === "Policy staff" ? "Offices to contact" : title);
    if (sponsorRecords.length === 0 && (!billsComplete || (target ? !ownBills.ok : !rosterComplete))) return node(id, title, "Source unavailable", "unavailable", `Congress.gov or GovInfo ${DOWN}`);
    if (sponsorRecords.length > 0)
      return node(
        id,
        title,
        target ? (ownMatches.length ? "Issue is on record" : "Part of the issue is on record") : "Offices with a record",
        "found",
        target
          ? `${memberName(target)} has sponsored ${ownMatches.length ? "a matching bill" : `bills whose titles cover part of ${about}. ${billsComplete && ownBills.ok ? "We found none that covers all of it" : "A source didn't fully answer, so there may be one that covers all of it"}`}. Which staff member covers the issue isn't confirmed: ask the office.`
          : loose
            ? `These current members sponsored bills whose titles cover part of ${about}. Which staff member covers the issue isn't confirmed: ask the office.`
            : "These current members sponsored a matching bill. Which staff member covers the issue isn't confirmed: ask the office.",
        sponsorRecords.slice(0, MAX_RECORDS),
      );
    return node(
      id,
      title,
      "No public record found",
      "missing",
      target
        ? `No bill sponsored by ${memberName(target)} in the ${congress}th Congress matches. Ask the office who covers ${about}.`
        : `No current member's bill title matches ${about}. Name an office, or use wider words.`,
    );
  };
  // Offices can be listed with only a phone, so this can be empty.
  const officeLinks = offices.flatMap((o) => {
    const url = o.contactPage ?? o.website;
    const list = o.sources.some((s) => s.source === SENATE_CONTACT_LIST) ? "Senate.gov" : "House.gov";
    return url ? [pointer(`${o.name}: ${o.contactPage ? "contact page" : "office website"}`, url, `Listed on ${list}`)] : [];
  });
  const schedulerNode = (id: string): MapNode =>
    node(
      id,
      "Office scheduler",
      "Office's own page",
      "reference",
      "We don't read office websites or name a scheduler. Find the office's published meeting-request steps here.",
      officeLinks.length ? officeLinks : officePages,
    );

  /** Only a bill number was given, and there is no usable title to match on. */
  const noTitle = (id: string, title: string): MapNode =>
    matchedBills.length > 0
      ? node(id, title, "Not checked", "reference", `The title of ${topicLabel} is too general to match on. Add the subject to check this too.`)
      : billsComplete
      ? node(id, title, "None found", "missing", `We couldn't find ${topicLabel}, so there was no title to match. Check the number, or add the subject.`)
      : node(id, title, "Not checked", "unavailable", `We couldn't read ${topicLabel} just now, so there was no title to match. Add the subject, or try again in a few minutes.`);

  // ── Committee meetings ──────────────────────────────────────────────────
  const now = Date.now();
  const topical = (meetings.ok ? meetings.value.list : []).filter(
    (m) =>
      m.date &&
      !/cancel|postpone/i.test(m.meetingStatus ?? "") &&
      matchesTopic(words, `${m.title ?? ""} ${m.committees.map((c) => c.name).join(" ")}`),
  );
  const ahead = topical.filter((m) => Date.parse(m.date!) >= now).sort((a, b) => a.date!.localeCompare(b.date!));
  const held = topical.filter((m) => Date.parse(m.date!) < now).sort((a, b) => b.date!.localeCompare(a.date!));
  const meetingRecord = (m: CommitteeMeetingSummary, dateLabel: string): EvidenceRecord => ({
    title: m.title || m.committees[0]?.name || "Committee meeting",
    detail: [m.committees[0]?.name, [m.location?.room, m.location?.building].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || undefined,
    source: "Congress.gov committee calendar",
    url: `https://www.congress.gov/event/${m.congress}th-congress/${m.chamber.toLowerCase()}-event/${m.eventId}`,
    date: m.date,
    dateLabel,
  });
  const staleNote = meetings.ok && meetings.value.stale ? " Congress.gov only partly answered, so this may be an older copy." : "";
  const eventNode = (id: string, title: string, list: CommitteeMeetingSummary[], when: "ahead" | "held"): MapNode => {
    if (!meetings.ok || (list.length === 0 && meetings.value.stale))
      return node(id, title, "Source unavailable", "unavailable", `The Congress.gov committee calendar ${DOWN}`);
    if (words.length === 0) return noTitle(id, title);
    if (list.length === 0)
      return node(
        id,
        title,
        when === "ahead" ? "None listed yet" : "None found",
        "missing",
        when === "ahead"
          ? `No upcoming committee meeting on Congress.gov matches ${about}. New ones are usually posted close to the date.`
          : `No recent committee meeting on Congress.gov matches ${about}.`,
      );
    return node(
      id,
      title,
      when === "ahead" ? "Verify public access" : `${plural(list.length, "past meeting")}`,
      "found",
      when === "ahead"
        ? `Officially listed. Dates move, and a listing doesn't say who will attend.${staleNote}`
        : `Recent meetings on this topic. Look there for witness statements and transcripts.${staleNote}`,
      list.slice(0, MAX_RECORDS).map((m) => meetingRecord(m, when === "ahead" ? "Scheduled" : "Held")),
    );
  };
  const organizerNode = (id: string): MapNode => {
    const names = Array.from(new Set(ahead.slice(0, MAX_RECORDS).flatMap((m) => m.committees.slice(0, 1).map((c) => c.name))));
    return node(
      id,
      "Event organizer",
      "Confirm date & venue",
      "reference",
      names.length
        ? `Confirm the date, room and public access with ${names.join("; ")}.`
        : "No event to confirm yet. These are the official calendars to watch.",
      [HOUSE_CALENDAR, SENATE_CALENDAR],
    );
  };

  // ── Agency releases ─────────────────────────────────────────────────────
  const followed = (setup.profile?.relevantAgencies ?? []).length > 0;
  const anyReleases = releases.ok ? releases.value.filter((r) => matchesStory(words, r.title, r.summary)) : [];
  // Most of a topic is enough only when nothing covers all of it. Otherwise
  // "VA homeless veterans" would return everything VA says about veterans.
  const wholeTopic = anyReleases.filter((r) => topicShare(words, `${r.title} ${r.summary ?? ""}`) === 1);
  const matchedReleases = wholeTopic.length ? wholeTopic : anyReleases;
  const releaseNode = (id: string, title = "Agency releases"): MapNode => {
    if (!releases.ok) return node(id, title, "Source unavailable", "unavailable", `The stored agency releases ${DOWN}`);
    if (words.length === 0) return noTitle(id, title);
    const scope = followed ? "the agencies your firm follows" : "the agencies we collect";
    if (matchedReleases.length === 0)
      return node(id, title, "None found", "missing", `No release from the last ${RELEASE_DAYS} days in ${scope} matches ${about}.`);
    return node(
      id,
      title,
      `${matchedReleases.length} already public`,
      "found",
      `${plural(matchedReleases.length, "published release")} from ${scope}, last ${RELEASE_DAYS} days.`,
      matchedReleases.slice(0, MAX_RECORDS).map((r) => ({
        title: r.title,
        source: r.agency,
        url: r.url,
        date: r.publishedAt?.toISOString() ?? null,
        dateLabel: "Published",
      })),
    );
  };

  // ── The firm's own contacts ─────────────────────────────────────────────
  const relevantContacts = firmContacts.filter((c) => {
    const role = `${c.title ?? ""} ${c.organization ?? ""}`;
    if (members.length) return members.some((m) => isName(role, m.lastName) || (c.lastName === m.lastName && c.firstName === m.firstName));
    return matchesTopic(words, role, true);
  });
  const contactNode = (id: string): MapNode => {
    if (relevantContacts.length === 0)
      return node(
        id,
        "Firm contact",
        "No match found",
        "missing",
        firmContacts.length === 0
          ? "Your Contacts list is empty, so there is no one to ask yet."
          : `No one in your Contacts (${firmContacts.length}) has ${members.length ? "that office" : about} in their title or organization.`,
      );
    return node(
      id,
      "Firm contact",
      "Existing relationship?",
      "found",
      "From your own contact records. They don't show how well you know each other: confirm this person can make an introduction.",
      relevantContacts.slice(0, MAX_RECORDS).map((c) => ({
        title: `${c.firstName} ${c.lastName}`,
        detail: [c.title, c.organization].filter(Boolean).join(", ") || undefined,
        source: "Your contacts",
        date: c.updatedAt?.toISOString() ?? null,
        dateLabel: "Record updated",
      })),
    );
  };
  if (staffHistoryAllowed(STAFF_HISTORY)) throw new Error("Staff history has no reader yet: see STAFF_HISTORY in shared/strategy-map.ts");
  const coworkerNode = node(
    "A2",
    "Former coworker",
    "Not checked",
    "off",
    "Staff job history is switched off until we confirm the right to keep and show it. Even then, a shared employer would only be a possible overlap, not proof that two people know each other.",
  );

  // ── Who reports on it ───────────────────────────────────────────────────
  const byline = (p: MediaPerson): EvidenceRecord => ({
    title: p.stories[0].title,
    detail: `${p.name}, ${[p.role ? [p.role.title, p.role.program].filter(Boolean).join(", ") : null, p.outlet].filter(Boolean).join(" · ")}`,
    source: p.stories[0].outlet,
    url: p.stories[0].url,
    date: p.stories[0].date,
    dateLabel: p.onAir ? "Aired or published" : "Published",
  });
  const reported = press.ok ? press.value : [];
  const printed = reported.filter((p) => !p.onAir);
  const aired = reported.filter((p) => p.onAir);
  const pressNode = (id: string, title: string, list: MediaPerson[], one: string): MapNode => {
    if (!press.ok) return node(id, title, "Source unavailable", "unavailable", `Your saved news stories ${DOWN}`);
    if (words.length === 0) return noTitle(id, title);
    if (list.length === 0) return node(id, title, "None found", "missing", `No ${one} on the stories we collect matches ${about}. That isn't proof nobody covers it.`);
    return node(id, title, plural(list.length, "person", "people"), "found", "Most recent story first. This is past work, not a current beat or a ranking.", list.slice(0, MAX_RECORDS).map(byline));
  };
  const newsroomNode = (id: string, list: MediaPerson[]): MapNode => {
    const pages = list.slice(0, MAX_RECORDS).map((p) => p.contact).filter((c, i, all) => all.findIndex((x) => x.url === c.url) === i);
    return node(
      id,
      "Newsroom contact",
      pages.length ? "Outlet's own page" : "No outlet yet",
      "reference",
      pages.length ? "Each outlet's public contact page. We don't list or guess a reporter's own details." : "Once you have an outlet, use the contact page on its own site.",
      pages.map((c) => ({ title: c.label, url: c.url, source: "Official outlet page", date: MEDIA_CHECKED, dateLabel: "Page checked" })),
    );
  };

  // ── Routes ──────────────────────────────────────────────────────────────
  const legislation = (id: "A" | "B" | "C"): MapRoute => ({
    id,
    name: "Legislative record",
    linkLabel: "Official record",
    nodes: [billsNode(`${id}1`), lastActionNode(`${id}2`)],
    uncertainty: "Titles were matched by keyword. No official source promises what happens next or when.",
    nextAction: loose ? "Read the closest bill, or map again with its number." : matchedBills.length ? "Open the bill on Congress.gov and confirm it is the one you mean." : "Try a bill number, or wider words.",
  });
  const publicEvent = (id: "A" | "B" | "C", name: string): MapRoute => ({
    id,
    name,
    linkLabel: "If available",
    nodes: [eventNode(`${id}1`, "Official event", ahead, "ahead"), organizerNode(`${id}2`)],
    uncertainty: "A listing doesn't confirm public access, who will attend, or a chance to talk to anyone.",
    nextAction: ahead.length ? "Open the listing and confirm the date, room and public access." : "Check the official calendars again closer to the date.",
  });
  const agency = (id: "A" | "C", name: string): MapRoute => ({
    id,
    name,
    linkLabel: "Published",
    nodes: [
      releaseNode(`${id}1`),
      node(
        `${id}2`,
        "Dates and deadlines",
        "Read the release",
        "reference",
        "We don't pull dates out of releases. Open each one for comment periods and effective dates.",
        [pointer("Federal Register", "https://www.federalregister.gov/", "FederalRegister.gov")],
      ),
    ],
    uncertainty: "A release is the agency's own account. It may not cover every rule or deadline.",
    nextAction: matchedReleases.length ? "Read the release and note any dates it gives." : "Search the Federal Register for the rule or notice.",
  });

  const memberOffice = target
    ? node(
        "goal",
        `Office of ${memberName(target)}`,
        [target.state, target.chamber].filter(Boolean).join(" · "),
        "found",
        "On the official list of current members today. Confirm the right contact or scheduling channel with the office.",
        [
          { title: `${memberName(target)}, ${target.state}`, source: "Congress.gov member list", url: `https://www.congress.gov/member/${target.firstName.toLowerCase().replace(/[^a-z]/g, "")}-${target.lastName.toLowerCase().replace(/[^a-z]+/g, "-")}/${target.bioguideId}`, date: new Date().toISOString(), dateLabel: "Checked" },
          ...officePages,
        ],
      )
    : node(
        "goal",
        "Member's office",
        members.length > 1 ? "More than one match" : offices.length ? "Choose one of the listed offices" : "Name an office to narrow this",
        members.length > 1 ? "missing" : "reference",
        members.length > 1
          ? `That name matches ${members.slice(0, 4).map((m) => `${memberName(m)} (${m.state})`).join(", ")}. Add a first name or state.`
          : offices.length && !TITLED.test(objective)
            ? "No office is named yet. Pick one of the offices listed under \"Offices to contact\", or add a member's name to your objective."
            : !rosterComplete
            ? `The official member list ${DOWN}`
            : TITLED.test(objective)
              ? "We couldn't match that name to a current member of Congress. Check the spelling."
              : "No office is named yet. Confirm the right contact or scheduling channel once you choose one.",
        officePages,
      );

  const answer = (title: string, subtitle: string, summary: string) => node("goal", title, subtitle, "reference", summary);
  const plans: Record<MapIntent, () => { goal: MapNode; routes: MapRoute[] }> = {
    introduction: () => ({
      goal: memberOffice,
      routes: [
        {
          id: "A",
          name: "Possible introduction",
          linkLabel: "Potential link",
          nodes: [contactNode("A1"), coworkerNode],
          uncertainty: "Nothing here shows that your contact knows this office, or would make an introduction.",
          nextAction: relevantContacts.length ? "Ask your contact whether they know the office and are willing to introduce you." : "Add someone who knows this office to Contacts, or use Route B.",
        },
        {
          id: "B",
          name: "Direct office route",
          linkLabel: "Direct official",
          nodes: [policyStaffNode("B1"), schedulerNode("B2")],
          uncertainty: "Staff roles, and whether the office will take the meeting, are not confirmed.",
          nextAction: offices.length
            ? "Call one of the listed offices, or use its contact page, and ask how to request a meeting."
            : target || sponsorRecords.length
              ? "Open the office's website and follow its meeting-request steps."
              : "Choose an office, then follow its meeting-request steps.",
        },
        publicEvent("C", "Public event route"),
      ],
    }),
    information: () => ({
      goal: answer("Your answer", "Next milestone, if published", "Compare the official records. If none gives a next date, no date has been published."),
      routes: [legislation("A"), publicEvent("B", "Committee calendar"), agency("C", "Agency record")],
    }),
    event: () => ({
      goal: answer("Confirmed event", "Date, place and access", "An event is only confirmed by its organizer. Check again the day before."),
      routes: [
        publicEvent("A", "Committee calendar"),
        {
          id: "B",
          name: "Floor schedule",
          linkLabel: "Check directly",
          nodes: [
            node("B1", "House floor", "Official schedule", "reference", "We link to the House schedule but don't read it here.", [HOUSE_CALENDAR]),
            node("B2", "Senate floor", "Official schedule", "reference", "We link to the Senate schedule but don't read it here.", [SENATE_FLOOR]),
          ],
          uncertainty: "Floor schedules change daily, and we haven't checked them for this topic.",
          nextAction: "Open each chamber's schedule and look for your bill or topic.",
        },
        agency("C", "Agency announcement"),
      ],
    }),
    prepare: () => ({
      goal: answer("Your meeting or memo", "What to bring", "Use only records you have opened and checked. Keep each source and date with the point it supports."),
      routes: [
        legislation("A"),
        {
          id: "B",
          name: "Hearing record",
          linkLabel: "Official record",
          nodes: [eventNode("B1", "Recent hearings", held, "held"), eventNode("B2", "Coming up", ahead, "ahead")],
          uncertainty: "Matched by title and committee. Transcripts can take months to appear.",
          nextAction: held.length || ahead.length ? "Open the hearing page and read the witness statements." : "Search Congress.gov for the committee that covers this.",
        },
        agency("C", "Agency position"),
      ],
    }),
    release: () => ({
      goal: target ? memberOffice : answer("Public audience", "Offices with an interest", "Share only what your organization has already published, through its own approved channel."),
      routes: [
        {
          id: "A",
          name: "Published release",
          linkLabel: "Already public",
          nodes: [
            releaseNode("A1", "Public release"),
            node("A2", "Release authority", "You confirm", "missing", "We can't tell whether your organization cleared something. Confirm it is approved and published before you share it."),
          ],
          uncertainty: "We only see releases from agency news feeds we collect. Service, command and DVIDS pages aren't included yet.",
          nextAction: "Confirm the release is public, then share its official link.",
        },
        {
          id: "B",
          name: "Official channel",
          linkLabel: "Direct official",
          nodes: [
            node("B1", "Legislative affairs", "Your own office", "missing", "Many agencies and military services route contact with Congress through a legislative affairs or liaison office. Check your own rules first."),
            policyStaffNode("B2", "Interested offices"),
          ],
          uncertainty: "A committee role or a sponsored bill shows the office covers the topic, not that it asked for your release.",
          nextAction: "Ask your legislative affairs office who should share it, and how.",
        },
        publicEvent("C", "Public event"),
      ],
    }),
    media: () => ({
      goal: answer("The right reporter or program", "Confirm before you reach out", "Read their recent work first, then check the outlet's own page. People change beats and jobs."),
      routes: [
        {
          id: "A",
          name: "Reporters on this topic",
          linkLabel: "Dated bylines",
          nodes: [pressNode("A1", "Recent bylines", printed, "byline"), newsroomNode("A2", printed)],
          uncertainty: "A byline doesn't show that someone still covers this, or that they know you or an office you work with.",
          nextAction: printed.length ? "Read their latest story, then use the outlet's contact page." : "Try wider words, or search the Media Directory by outlet.",
        },
        {
          id: "B",
          name: "On air",
          linkLabel: "Dated programs",
          nodes: [pressNode("B1", "Hosts and correspondents", aired, "program segment"), newsroomNode("B2", aired)],
          uncertainty: "We check a short list of national programs, not local stations or every show.",
          nextAction: aired.length ? "Watch or read the segment, then use the program's contact page." : "Browse the on-air list in the Media Directory.",
        },
        legislation("C"),
      ],
    }),
  };

  const { goal, routes } = plans[intent]();
  const reporters: StrategyMap["reporters"] =
    intent === "media" || words.length === 0
      ? undefined
      : { status: !press.ok ? "unavailable" : reported.length ? "found" : "missing", total: reported.length, records: reported.slice(0, MAX_RECORDS).map(byline) };
  return {
    objective,
    intent,
    topic: topicLabel,
    workspace,
    start: node(
      "start",
      workspace.name,
      forClient ? "Your client's goal" : "Your contacts and stated goal",
      "found",
      forClient
        ? `Working for ${forClient.name}, a client on ${firmName}'s list. ${searched}`
        : `Working as your own office. ${searched}`,
      [],
    ),
    goal,
    routes,
    ...(contactList ? { contacts: contactList } : {}),
    limits: intent === "media" ? [...limitsFor(objective), MEDIA_LIMITS] : limitsFor(objective),
    mediaTopic: words.join(" "),
    reporters,
    checkedAt: new Date().toISOString(),
  };
}
