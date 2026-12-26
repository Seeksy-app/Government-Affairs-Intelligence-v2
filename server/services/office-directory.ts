import { STATES } from "@shared/casework";
import { pageSize, type PublicListing, type DirectoryPage } from "@shared/public-offices";
// Congressional offices and their published contact channels, from Congress's
// own directories: the House Clerk's member file, House.gov's list of offices,
// and the Senate's contact and committee files. None of these is Congress.gov,
// so offices still show when Congress.gov is down. The pages are the same for
// everyone: nothing about the reader or the objective is sent.
import { gunzipSync } from "zlib";
import * as cheerio from "cheerio";
import type { EvidenceRecord, OfficeContact, OfficeList } from "@shared/strategy-map";
import { committeesFor } from "@shared/topic-committees";
import { officialUrl } from "./casework-offices";

const CLERK_XML = "https://clerk.house.gov/xml/lists/MemberData.xml";
/** How a senator's contact details are credited. */
export const SENATE_CONTACT_LIST = "Senate.gov contact list";
const HOUSE_OFFICES = "https://www.house.gov/representatives";
const SENATE_CONTACTS_XML = "https://www.senate.gov/general/contact_information/senators_cfm.xml";
const SENATE_CONTACTS = "https://www.senate.gov/senators/senators-contact.htm";
const senateCommitteeXml = (code: string) => `https://www.senate.gov/general/committee_membership/committee_memberships_${code}.xml`;

const FRESH_MS = 6 * 60 * 60_000;
/** Past this, an older copy is no longer good enough to call current. */
const KEEP_MS = 3 * 86_400_000;
const TIMEOUT_MS = 8_000;
const RETRY_MS = 15_000;

type Read<T> = { value: T; checkedAt: string };
type Entry = { at: number; tried: number; value?: unknown; pending?: Promise<unknown> };
const cache = new Map<string, Entry>();

/** The parsed page, from memory when recent. An older copy stands in for a failed read, with its own date. */
async function read<T>(url: string, parse: (body: string) => T): Promise<Read<T> | null> {
  const now = Date.now();
  const entry: Entry = cache.get(url) ?? { at: 0, tried: 0 };
  cache.set(url, entry);
  if (now - entry.at > FRESH_MS && (entry.pending || now - entry.tried > RETRY_MS)) {
    entry.pending ??= (async () => {
      entry.tried = Date.now();
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "Mozilla/5.0 (compatible; directory-check)" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // Loading cheerio can swap the client behind fetch for one that hands back gzip as it came.
        const raw = Buffer.from(await res.arrayBuffer());
        entry.value = parse((raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw, { maxOutputLength: 20_000_000 }) : raw).toString("utf8"));
        entry.at = Date.now();
      } catch (e) {
        console.warn(`[office-directory] ${new URL(url).pathname} not read: ${(e as Error)?.message}`);
      } finally {
        entry.pending = undefined;
      }
    })();
    await entry.pending;
  }
  if (entry.value === undefined || Date.now() - entry.at > KEEP_MS) return null;
  return { value: entry.value as T, checkedAt: new Date(entry.at).toISOString() };
}

type Office = { district?: string; id: string; first: string; last: string; state: string; name: string; phone: string | null; website: string | null; contactPage: string | null };
type HouseFile = {
  congress: number;
  /** The date printed in the Clerk's file, YYYY-MM-DD. */
  published: string | null;
  members: Map<string, Office>;
  /** Committee code → its phone and the member listed first on each side. */
  committees: Map<string, { phone: string | null; chair: string | null; ranking: string | null }>;
};

const digits = (s: string) => s.replace(/\D/g, "");
/** "(202) 225-3527" from "225-3527" or a full number; null for anything else. */
function phoneOf(raw: string | undefined): string | null {
  const d = digits(raw ?? "");
  const local = d.length === 7 ? d : d.length === 10 && d.startsWith("202") ? d.slice(3) : null;
  return local ? `(202) ${local.slice(0, 3)}-${local.slice(3)}` : null;
}

export function parseClerk(xml: string): HouseFile {
  const $ = cheerio.load(xml, { xml: true });
  const congress = Number($("title-info > congress-num").first().text());
  const majority = $("title-info > majority").first().text().trim();
  const minority = $("title-info > minority").first().text().trim();
  if (!congress || !majority || !minority || $("members > member").length < 300) throw new Error("not the member file we know");
  const printed = Date.parse(`${$("MemberData").attr("publish-date") ?? ""} 12:00 UTC`);
  const out: HouseFile = { congress, published: Number.isNaN(printed) ? null : new Date(printed).toISOString().slice(0, 10), members: new Map(), committees: new Map() };
  $("committees > committee").each((_, c) => {
    out.committees.set($(c).attr("comcode") ?? "", { phone: phoneOf($(c).attr("com-phone")), chair: null, ranking: null });
  });
  $("members > member").each((_, m) => {
    const info = $(m).children("member-info");
    const get = (tag: string) => info.children(tag).text().trim();
    const id = get("bioguideID");
    // A vacant seat has a row but no member.
    if (!/^[A-Z]\d{6}$/.test(id) || !get("official-name")) return;
    const state = (info.children("state").attr("postal-code") ?? "").replace(/^AQ$/, "AS");
    const title = state === "PR" ? "Resident Commissioner" : /^(?:AS|DC|GU|MP|VI)$/.test(state) ? "Del." : "Rep.";
    out.members.set(id, { id, district: $(m).children("statedistrict").text().trim().replace(/^AQ/, "AS"), first: get("firstname"), last: get("lastname"), state, name: `${title} ${get("official-name")} (${get("party")}-${state})`, phone: phoneOf(get("phone")), website: null, contactPage: null });
    const side = get("caucus") || get("party");
    $(m)
      .find("committee-assignments > committee")
      .each((_, a) => {
        const c = out.committees.get($(a).attr("comcode") ?? "");
        if (!c) return;
        if (side === majority && /^chair(?:man|woman)?$/i.test($(a).attr("leadership") ?? "")) c.chair = id;
        // The file gives a rank, not the title, so this is the minority member listed first.
        if (side === minority && $(a).attr("rank") === "1") c.ranking = id;
      });
  });
  return out;
}

/** Phone number → office website, with the last name to check the pair against. */
export function parseHouseSites(html: string): Map<string, { site: string; name: string }> {
  const out = new Map<string, { site: string; name: string }>();
  for (const row of html.split(/<tr\b/i)) {
    const phone = row.match(/\(202\)\s*\d{3}-\d{4}/)?.[0];
    const link = row.match(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/i);
    const site = officialUrl(link?.[1]);
    if (phone && link && site?.hostname.endsWith(".house.gov")) out.set(digits(phone), { site: site.href, name: link[2] });
  }
  if (out.size < 300) throw new Error("not the office list we know");
  return out;
}

export function parseSenators(xml: string): Office[] {
  const $ = cheerio.load(xml, { xml: true });
  const list = $("member")
    .toArray()
    .map((m) => {
      const get = (tag: string) => $(m).children(tag).text().trim();
      const [first, last, state] = [get("first_name"), get("last_name"), get("state")];
      return { id: get("bioguide_id"), first, last, state, name: `Sen. ${first} ${last} (${get("party")}-${state})`, phone: phoneOf(get("phone")), website: officialUrl(get("website"))?.href ?? null, contactPage: officialUrl(get("email"))?.href ?? null };
    })
    .filter((m) => m.id && m.last);
  if (list.length < 80) throw new Error("not the senator list we know");
  return list;
}

type Lead = { first: string; last: string; state: string };
export function parseSenateCommittee(xml: string): { chair: Lead | null; ranking: Lead | null } {
  const $ = cheerio.load(xml, { xml: true });
  const members = $("committees > members > member").toArray();
  if (members.length < 5) throw new Error("not the committee list we know");
  const lead = (title: RegExp): Lead | null => {
    const m = members.find((x) => title.test($(x).children("position").text().trim()));
    return m ? { first: $(m).find("name > first").text().trim(), last: $(m).find("name > last").text().trim(), state: $(m).children("state").text().trim() } : null;
  };
  // Indian Affairs calls its senior minority member the vice chairman.
  return { chair: lead(/^chair(?:man|woman)?$/i), ranking: lead(/^(?:ranking|vice chair(?:man|woman)?)$/i) };
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Each new Congress starts January 3 of an odd year, and committees reorganize over the weeks that follow. */
export function turnoverNote(now = new Date()): string | null {
  const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  if (year % 2 === 0 && month >= 10) return `A new Congress starts January 3, ${year + 1}. Members and committee roles can change then, so check again after that date.`;
  if (year % 2 === 1 && month === 0 && day < 3) return `A new Congress starts January 3, ${year}. Members and committee roles can change then, so check again after that date.`;
  if (year % 2 === 1 && month <= 1) return "A new Congress has just started, and committees are still settling roles. Confirm the role with the office.";
  return null;
}

/** Starts reading the shared lists, so they are ready by the time the other sources answer. */
export function startOfficeLists() {
  void read(CLERK_XML, parseClerk);
  void read(HOUSE_OFFICES, parseHouseSites);
  void read(SENATE_CONTACTS_XML, parseSenators);
}

export type OfficeRequest = {
  /** What the objective is about, in plain words. Used here only: it is never sent. */
  subject: string;
  congress: number;
  /** A member the reader named: only that office is listed. */
  named?: { id: string } | null;
  /** Sponsors of matching bills, by public ID, with the reason to show. */
  sponsors?: { id: string; reason: string; source: EvidenceRecord }[];
  /** The bills' titles cover only part of the topic. */
  partly?: boolean;
};

export async function findOffices({ subject, congress, named, sponsors = [], partly = false }: OfficeRequest): Promise<OfficeList | null> {
  const topic = named ? null : committeesFor(subject);
  if (!topic && !named && sponsors.length === 0) return null;
  const [clerk, sites, senators, senateCommittee] = await Promise.all([
    read(CLERK_XML, parseClerk),
    read(HOUSE_OFFICES, parseHouseSites),
    read(SENATE_CONTACTS_XML, parseSenators),
    topic ? read(senateCommitteeXml(topic.senate.code), parseSenateCommittee) : null,
  ]);
  // Last Congress's file still names last Congress's chairs.
  const house = clerk && clerk.value.congress === congress ? clerk : null;

  const houseOffice = (id: string | null | undefined) => {
    const m = id ? house?.value.members.get(id) : undefined;
    if (!m || !house) return null;
    const listed = m.phone ? sites?.value.get(digits(m.phone)) : undefined;
    const same = listed && plain(listed.name).includes(plain(m.last)) ? listed : undefined;
    // House.gov lists the number and the site together; the Clerk alone gives the number.
    const sources: EvidenceRecord[] =
      same && sites
        ? [{ title: "Phone and website", source: "House.gov office list", url: HOUSE_OFFICES, date: sites.checkedAt, dateLabel: "Checked" }]
        : [{ title: "Phone", source: "House Clerk", url: `https://clerk.house.gov/members/${m.id}`, date: house.value.published ?? house.checkedAt, dateLabel: house.value.published ? "Published" : "Checked" }];
    return { ...m, website: same?.site ?? null, sources };
  };
  const senateOffice = (m: Office | undefined) =>
    m && senators ? { ...m, sources: [{ title: "Phone and contact page", source: SENATE_CONTACT_LIST, url: SENATE_CONTACTS, date: senators.checkedAt, dateLabel: "Checked" }] as EvidenceRecord[] } : null;
  const officeById = (id: string) => houseOffice(id) ?? senateOffice(senators?.value.find((s) => s.id === id));

  const offices: OfficeContact[] = [];
  const add = (o: ReturnType<typeof officeById>, role: string, why?: EvidenceRecord) => {
    // Only offices we can give a way to reach.
    if (!o || !(o.phone || o.website || o.contactPage) || offices.some((x) => x.id === o.id)) return;
    offices.push({ id: o.id, name: o.name, role, phone: o.phone, website: o.website, contactPage: o.contactPage, sources: why ? [why, ...o.sources] : o.sources });
  };

  if (named) add(officeById(named.id), "The office you named");
  const committees: OfficeList["committees"] = [];
  if (topic) {
    const h = house?.value.committees.get(topic.house.code);
    committees.push({ name: topic.house.name, site: topic.house.site, phone: h?.phone ?? null }, { name: topic.senate.name, site: topic.senate.site, phone: null });
    const role = (url: string, source: string, date: string | null, dateLabel: string): EvidenceRecord => ({ title: "Committee role", source, url, date, dateLabel });
    if (house && h) {
      const why = role(`https://clerk.house.gov/committees/${topic.house.code}`, "House Clerk committee list", house.value.published ?? house.checkedAt, house.value.published ? "Published" : "Checked");
      add(houseOffice(h.chair), `Chair, ${topic.house.name}`, why);
      add(houseOffice(h.ranking), `Ranking member, ${topic.house.name}`, why);
    }
    if (senateCommittee && senators) {
      const why = role(`https://www.senate.gov/general/committee_membership/committee_memberships_${topic.senate.code}.htm`, "Senate.gov committee list", senateCommittee.checkedAt, "Checked");
      // Two senators can share a last name, never a last name and a state.
      const find = (l: Lead | null) => (l ? senateOffice(senators.value.find((s) => plain(s.last) === plain(l.last) && s.state === l.state)) : null);
      add(find(senateCommittee.value.chair), `Chair, ${topic.senate.name}`, why);
      add(find(senateCommittee.value.ranking), `${topic.senate.code === "SLIA" ? "Vice chair" : "Ranking member"}, ${topic.senate.name}`, why);
    }
  }
  for (const s of sponsors) add(officeById(s.id), s.reason, s.source);
  if (offices.length === 0 && committees.length === 0) return null;

  const billWords = partly ? "sponsors of bills that match part of it" : "sponsors of matching bills";
  const notes: string[] = [];
  if (topic && offices.some((o) => o.role.startsWith("Ranking member, House"))) notes.push("The House Clerk's file gives each member's rank, not a title. The House ranking member is the minority member it lists first.");
  if (topic && !(house && senateCommittee && senators)) notes.push("One of the official directories didn't answer, so some names or numbers may be missing. The committees' own sites are linked below.");
  const turnover = turnoverNote();
  if (turnover) notes.push(turnover);
  return {
    offices,
    committees,
    basis: named
      ? "The office you named, from Congress's own directories."
      : topic
        ? `Leaders from both parties on the committees that cover ${topic.label}${offices.some((o) => !/^(?:Chair|Ranking member|Vice chair), /.test(o.role)) ? `, then ${billWords}` : ""}. Other committees may share this topic.`
        : `Members of Congress now who are ${billWords}.`,
    notes,
  };
}

export async function publicDirectory(
  query: string,
  chamber: string,
  page: number,
): Promise<DirectoryPage> {
  const sources: DirectoryPage["sources"] = [];
  const listings: PublicListing[] = [];
  const [house, sites, senate] = await Promise.all([
    read(CLERK_XML, parseClerk),
    read(HOUSE_OFFICES, parseHouseSites),
    read(SENATE_CONTACTS_XML, parseSenators),
  ]);
  sources.push(
    {
      chamber: "House",
      label: house
        ? "House Clerk · Congress " + house.value.congress
        : "House Clerk",
      url: CLERK_XML,
      checked: house?.checkedAt ?? null,
      published: house?.value.published,
      count: house?.value.members.size,
    },
    {
      label: "House office sites",
      url: HOUSE_OFFICES,
      checked: sites?.checkedAt ?? null,
    },
    {
      chamber: "Senate",
      label: "Senate contact list",
      url: SENATE_CONTACTS_XML,
      checked: senate?.checkedAt ?? null,
      count: senate?.value.length,
    },
  );
  house?.value.members.forEach((m) => {
    const site = m.phone ? sites?.value.get(digits(m.phone)) : undefined;
    listings.push({
      name: m.name,
      office: m.district || m.state,
      chamber: "House",
      role: "House office",
      phone: m.phone,
      website:
        site && m.last && plain(site.name).includes(plain(m.last))
          ? site.site
          : null,
    });
  });
  senate?.value.forEach((m) =>
    listings.push({
      name: m.name,
      office: m.state,
      chamber: "Senate",
      role: "Senate office",
      phone: m.phone,
      website: m.website,
      contact: m.contactPage,
    }),
  );
  const stateCode = STATES[query.toUpperCase()] ? query.toUpperCase() : null;
  const terms = plain(query).split(/\s+/).filter(Boolean);
  const matches = listings
    .filter((r) => {
      if (chamber && chamber !== r.chamber) return false;
      if (stateCode) return r.office.slice(0, 2) === stateCode;
      const text = plain(
        [r.name, r.office, r.role, STATES[r.office.slice(0, 2)]].join(" "),
      );
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    sources,
    rows: matches.slice(page * pageSize, (page + 1) * pageSize),
    total: matches.length,
    note: turnoverNote(),
  };
}
