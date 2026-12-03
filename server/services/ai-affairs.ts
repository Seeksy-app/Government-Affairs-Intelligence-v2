// AI Affairs (/ai-affairs): AI legislation in Congress and every state, and an
// AI engagement score for each member of Congress.
//
// Data, all public:
//  - LegiScan getSearch, state=ALL, current sessions, for "artificial
//    intelligence" — at most MAX_PAGES queries (50 bills each) per weekly run,
//    from Render only, counted against the LegiScan budget like every call.
//  - Congress.gov (free) for federal sponsors and co-sponsors, re-read only
//    when LegiScan's change_hash moves or the copy is two weeks old.
//  - SearchAPI google_news, only when someone asks for a member's recent AI
//    coverage (cached a day, 30 per firm per day).
// Bills are stored in ai_policy_bills (migration 0014) and served from there.
//
// The score measures engagement on the public record, not understanding:
// nothing public measures understanding, and the breakdown is always shown.
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { aiPolicyBills, aiPolicySync, type AiBillSponsor, type AiBillStage, type AiPolicyBill } from "@shared/schema";
import { LEGISCAN_ATTRIBUTION, US_STATES } from "@shared/bill-label";
import { searchBillsPage, isLegiScanConfigured, type SearchPageResult } from "./legiscan-api";
import { CongressAPI, type SimpleMember } from "./congress-api";

const TAG = "[ai-affairs]";
const QUERY = '"artificial intelligence"';
const MAX_PAGES = 40; // ≤ 40 LegiScan queries a week (~170 a month)
const RUN_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 6 * 60 * 60 * 1000;
const SPONSORS_STALE_MS = 14 * 24 * 60 * 60 * 1000;
const CONGRESS_BASE = "https://api.congress.gov/v3";

// Bills count as AI bills only when their title is about AI. LegiScan's
// relevance is relative (every result scores 87–100), so it can't tell a
// deepfake bill from a budget that mentions AI once. Federal bills whose
// title doesn't say AI get a second look: Congress.gov's official title and
// its "Artificial intelligence" subject tag.
const AI_TITLE =
  /artificial intelligence|\bA\.?I\.?\b|algorithm|automated decision|deep ?fakes?|synthetic (media|images?|content|performer|voice)|machine learning|chat ?bots?|generative|digital replica|digitally (altered|created|manipulated)|frontier (ai|model)|large language|neural|facial recognition|content provenance|provenance (data|information)|materially deceptive|deceptive (audio|video|media|synthetic)|surveillance[- ](based )?pric|data cent(er|re)s?\b|\brobot/i;
// Bump to re-run the sync on the next deploy (the filter changed).
const SYNC_VERSION = 2;

export const STAGE_LABEL: Record<AiBillStage, string> = {
  introduced: "Introduced",
  advancing: "Moving",
  passed: "Passed legislature",
  enacted: "Law",
  stalled: "Stalled or vetoed",
};

export function stageFromAction(text: string | null | undefined): AiBillStage {
  const t = text ?? "";
  if (/vetoed|veto sustained|died|indefinitely postponed|withdrawn|failed (to pass|passage)|tabled/i.test(t)) return "stalled";
  if (/signed by (the )?(governor|president)|became (public )?law|chaptered|public law|act no\.|approved by (the )?governor|session law|enacted/i.test(t)) return "enacted";
  if (/enrolled|sent to (the )?governor|presented to (the )?(governor|president)|to governor|delivered to (the )?governor|passed both|cleared for/i.test(t)) return "passed";
  if (/passed|third reading|reported|do pass|engrossed|ordered|committee report|placed on (the )?calendar|second reading|adopted|agreed to/i.test(t)) return "advancing";
  return "introduced";
}

// LegiScan numbers Congress's bills "HB1234" (H.R. 1234), "SB12" (S. 12)…
const US_TYPES: Array<[RegExp, string, string]> = [
  [/^HJR(\d+)$/i, "hjres", "H.J.Res."],
  [/^SJR(\d+)$/i, "sjres", "S.J.Res."],
  [/^HCR(\d+)$/i, "hconres", "H.Con.Res."],
  [/^SCR(\d+)$/i, "sconres", "S.Con.Res."],
  [/^HB(\d+)$/i, "hr", "H.R."],
  [/^SB(\d+)$/i, "s", "S."],
  [/^HR(\d+)$/i, "hres", "H.Res."],
  [/^SR(\d+)$/i, "sres", "S.Res."],
];

function federalParts(billNumber: string): { type: string; no: number; label: string } | null {
  const n = billNumber.replace(/\s+/g, "");
  for (const [re, type, label] of US_TYPES) {
    const m = n.match(re);
    if (m) return { type, no: Number(m[1]), label: `${label} ${Number(m[1])}` };
  }
  return null;
}

function currentCongress(d = new Date()): number {
  return Math.floor((d.getUTCFullYear() - 1789) / 2) + 1;
}

export function billLabel(b: Pick<AiPolicyBill, "jurisdiction" | "billNumber">): string {
  if (b.jurisdiction === "US") return federalParts(b.billNumber)?.label ?? b.billNumber;
  return `${b.jurisdiction} ${b.billNumber.replace(/^([A-Z]+)(\d)/, "$1 $2")}`;
}

function isResolution(b: Pick<AiPolicyBill, "billType">): boolean {
  return !!b.billType && /res$/.test(b.billType);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Weekly sync ─────────────────────────────────────────────────────────────

let running = false;

async function syncState(): Promise<{ lastStartedAt: Date | null; lastOkAt: Date | null; detail: Record<string, any> | null }> {
  const [row] = await db.select().from(aiPolicySync).where(eq(aiPolicySync.id, "main")).limit(1);
  return { lastStartedAt: row?.lastStartedAt ?? null, lastOkAt: row?.lastOkAt ?? null, detail: (row?.detail as Record<string, any>) ?? null };
}

async function upsertBill(r: SearchPageResult, seenAt: Date, officialTitle?: string): Promise<void> {
  const jurisdiction = r.state.toUpperCase();
  const fed = jurisdiction === "US" ? federalParts(r.billNumber) : null;
  const stage = stageFromAction(r.lastAction);
  const title = officialTitle || r.title;
  await db
    .insert(aiPolicyBills)
    .values({
      legiscanBillId: r.legiscanBillId,
      jurisdiction,
      billNumber: r.billNumber,
      title,
      stage,
      lastAction: r.lastAction,
      lastActionDate: r.lastActionDate,
      url: r.url,
      relevance: r.relevance,
      changeHash: r.changeHash,
      congress: fed ? currentCongress() : null,
      billType: fed?.type ?? null,
      billNo: fed?.no ?? null,
      lastSeenAt: seenAt,
    })
    .onConflictDoUpdate({
      target: aiPolicyBills.legiscanBillId,
      set: {
        // Federal titles are replaced by Congress.gov's below; keep them.
        title: jurisdiction === "US" ? sql`${aiPolicyBills.title}` : title,
        lastAction: r.lastAction,
        lastActionDate: r.lastActionDate,
        url: r.url,
        relevance: r.relevance,
        lastSeenAt: seenAt,
        updatedAt: seenAt,
        // Federal stages come from Congress.gov below; keep them.
        stage: jurisdiction === "US" ? sql`${aiPolicyBills.stage}` : stage,
        changeHash: r.changeHash,
        // A changed bill gets its sponsors re-read.
        sponsorsSyncedAt: sql`case when ${aiPolicyBills.changeHash} is distinct from ${r.changeHash} then null else ${aiPolicyBills.sponsorsSyncedAt} end`,
      },
    });
}

/** Congress.gov's word on a federal bill whose LegiScan title doesn't say AI. */
async function federalIsAi(r: SearchPageResult): Promise<{ ai: boolean; title?: string; untagged: boolean }> {
  const fed = federalParts(r.billNumber);
  if (!fed) return { ai: false, untagged: false };
  const base = `/bill/${currentCongress()}/${fed.type}/${fed.no}`;
  const detail = await congressGet(base);
  const title: string | undefined = detail?.bill?.title ?? undefined;
  if (title && AI_TITLE.test(title)) return { ai: true, title, untagged: false };
  const subj = await congressGet(`${base}/subjects`, { limit: 250 });
  const names: string[] = (subj?.subjects?.legislativeSubjects ?? []).map((x: any) => String(x?.name ?? ""));
  if (names.some((n) => /artificial intelligence/i.test(n))) return { ai: true, title, untagged: false };
  // CRS tags new bills weeks after introduction; an untagged bill is asked again next run.
  return { ai: false, title, untagged: names.length === 0 };
}

export async function runAiPolicySync(reason: string): Promise<void> {
  if (running) return;
  running = true;
  const startedAt = new Date();
  const detail: Record<string, unknown> = { reason };
  console.log(`${TAG} sync starting (${reason})`);
  try {
    await db
      .insert(aiPolicySync)
      .values({ id: "main", lastStartedAt: startedAt })
      .onConflictDoUpdate({ target: aiPolicySync.id, set: { lastStartedAt: startedAt } });

    const prev = (await syncState()).detail;
    const prevRejected: Record<string, string> = (prev?.rejected as Record<string, string>) ?? {};
    const rejected: Record<string, string> = {};
    const toCheck: SearchPageResult[] = [];

    // 1) LegiScan search, every legislature, relevance order.
    let pages = 0;
    let pageTotal = 1;
    let kept = 0;
    let seen = 0;
    let complete = true;
    for (let page = 1; page <= Math.min(pageTotal, MAX_PAGES); page++) {
      let res;
      try {
        res = await searchBillsPage("ALL", QUERY, page);
      } catch (e) {
        complete = false;
        console.warn(`${TAG} LegiScan page ${page} failed:`, (e as Error)?.message);
        break;
      }
      pages++;
      pageTotal = res.pageTotal;
      for (const r of res.results) {
        seen++;
        if (!r.legiscanBillId || !r.state) continue;
        if (AI_TITLE.test(r.title)) {
          kept++;
          await upsertBill(r, startedAt);
        } else if (r.state.toUpperCase() === "US" && federalParts(r.billNumber)) {
          // Rejected before and unchanged since: no need to ask again.
          if (prevRejected[r.legiscanBillId] && prevRejected[r.legiscanBillId] === (r.changeHash ?? "")) {
            rejected[r.legiscanBillId] = r.changeHash ?? "";
          } else {
            toCheck.push(r);
          }
        }
      }
      if (page < Math.min(pageTotal, MAX_PAGES)) await sleep(700); // LegiScan asks for ≤ 2 requests a second
    }
    // 1b) Federal bills without "AI" in the title: ask Congress.gov.
    let federalChecked = 0;
    let federalKept = 0;
    let federalCheckFailed = 0;
    if (process.env.CONGRESS_API_KEY) {
      for (const r of toCheck) {
        try {
          const v = await federalIsAi(r);
          federalChecked++;
          if (v.ai) {
            federalKept++;
            kept++;
            await upsertBill(r, startedAt, v.title);
          } else if (!v.untagged) {
            rejected[r.legiscanBillId] = r.changeHash ?? "";
          }
        } catch (e) {
          federalCheckFailed++;
          if (federalCheckFailed <= 3) console.warn(`${TAG} Congress.gov check ${r.billNumber} failed:`, (e as Error)?.message);
          // Not removed this run if we couldn't check it.
          await db.update(aiPolicyBills).set({ lastSeenAt: startedAt }).where(eq(aiPolicyBills.legiscanBillId, r.legiscanBillId));
        }
        await sleep(150);
      }
    }

    Object.assign(detail, {
      // Only a complete run clears out bills the old filter kept.
      version: complete && pages > 0 ? SYNC_VERSION : prev?.version ?? null,
      pages,
      pageTotal,
      seen,
      kept,
      complete,
      federalChecked,
      federalKept,
      federalCheckFailed,
      rejected,
    });
    console.log(
      `${TAG} LegiScan: ${pages} page(s) of ${pageTotal}, ${seen} results, ${kept} AI bills kept (${federalKept} of ${federalChecked} federal bills confirmed by Congress.gov)`,
    );

    // Bills that dropped out of a complete search (session over, bill gone).
    if (complete && pages > 0) {
      const gone = await db.execute(sql`delete from ai_policy_bills where last_seen_at < ${new Date(startedAt.getTime() - 60_000)}`);
      detail.removed = (gone as any).rowCount ?? null;
    }

    // 2) Federal sponsors from Congress.gov.
    detail.federal = await syncFederalSponsors();

    const finishedAt = new Date();
    await db
      .update(aiPolicySync)
      .set({ lastFinishedAt: finishedAt, lastOkAt: pages > 0 ? finishedAt : undefined, detail })
      .where(eq(aiPolicySync.id, "main"));
    scoreCache = null;
    console.log(`${TAG} sync done in ${Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)}s`, JSON.stringify({ ...detail, rejected: Object.keys(rejected).length }));
  } catch (e) {
    console.error(`${TAG} sync failed:`, e);
    await db.update(aiPolicySync).set({ lastFinishedAt: new Date(), detail: { ...detail, error: String((e as Error)?.message ?? e) } }).where(eq(aiPolicySync.id, "main")).catch(() => {});
  } finally {
    running = false;
  }
}

async function congressGet(path: string, params: Record<string, string | number> = {}): Promise<any> {
  const key = process.env.CONGRESS_API_KEY;
  if (!key) throw new Error("CONGRESS_API_KEY missing");
  const url = new URL(`${CONGRESS_BASE}${path}`);
  url.searchParams.set("api_key", key);
  url.searchParams.set("format", "json");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Congress.gov ${res.status}`);
  return res.json();
}

/** "Sen. Cruz, Ted [R-TX]" → "Ted Cruz" (party and state are shown separately). */
function plainName(full: string): string {
  const n = full.replace(/^(Rep|Sen|Del|Resident Commissioner)\.\s+/, "").replace(/\s*\[[^\]]*\]\s*$/, "").trim();
  const [last, first] = n.split(",").map((x) => x.trim());
  return first ? `${first} ${last}` : n;
}

function toSponsor(p: any, role: AiBillSponsor["role"]): AiBillSponsor | null {
  if (!p?.bioguideId) return null;
  return {
    bioguideId: String(p.bioguideId),
    name: plainName(String(p.fullName ?? `${p.firstName ?? ""} ${p.lastName ?? ""}`)),
    party: p.party ?? null,
    state: p.state ?? null,
    district: p.district != null ? Number(p.district) : null,
    role,
  };
}

async function syncFederalSponsors(): Promise<Record<string, number>> {
  if (!process.env.CONGRESS_API_KEY) return { skipped: 1 };
  const stale = new Date(Date.now() - SPONSORS_STALE_MS);
  const rows = await db.execute(sql`
    select legiscan_bill_id, congress, bill_type, bill_no from ai_policy_bills
    where jurisdiction = 'US' and bill_type is not null
      and (sponsors_synced_at is null or sponsors_synced_at < ${stale})
  `);
  let ok = 0;
  let failed = 0;
  for (const r of rows.rows as Array<{ legiscan_bill_id: number; congress: number; bill_type: string; bill_no: number }>) {
    try {
      const base = `/bill/${r.congress}/${r.bill_type}/${r.bill_no}`;
      const detail = await congressGet(base);
      const bill = detail?.bill ?? {};
      const sponsors: AiBillSponsor[] = (bill.sponsors ?? []).map((p: any) => toSponsor(p, "sponsor")).filter(Boolean);
      if (Number(bill.cosponsors?.count) > 0) {
        let offset = 0;
        for (;;) {
          const page = await congressGet(`${base}/cosponsors`, { limit: 250, offset });
          const list = page?.cosponsors ?? [];
          for (const p of list) {
            const s = toSponsor(p, "cosponsor");
            if (s) sponsors.push(s);
          }
          offset += list.length;
          if (list.length < 250) break;
        }
      }
      const actionText = bill.latestAction?.text ?? null;
      const stage: AiBillStage = Array.isArray(bill.laws) && bill.laws.length > 0 ? "enacted" : stageFromAction(actionText);
      await db
        .update(aiPolicyBills)
        .set({
          sponsors,
          sponsorsSyncedAt: new Date(),
          stage,
          lastAction: actionText ?? undefined,
          lastActionDate: bill.latestAction?.actionDate ?? undefined,
          title: bill.title ?? undefined,
        })
        .where(eq(aiPolicyBills.legiscanBillId, r.legiscan_bill_id));
      ok++;
    } catch (e) {
      failed++;
      if (failed <= 3) console.warn(`${TAG} Congress.gov ${r.bill_type}${r.bill_no} failed:`, (e as Error)?.message);
    }
    await sleep(150);
  }
  console.log(`${TAG} Congress.gov sponsors: ${ok} updated, ${failed} failed`);
  return { updated: ok, failed };
}

// Weekly, Render only: the first check runs a few minutes after boot so the
// first deploy fills the table.
let started = false;
export function startAiPolicyScheduler(): void {
  if (started) return;
  if (process.env.NODE_ENV !== "production" || !process.env.RENDER) {
    console.log(`${TAG} weekly sync off (runs on Render only)`);
    return;
  }
  if (!isLegiScanConfigured()) {
    console.log(`${TAG} weekly sync off: LEGISCAN_API_KEY not set`);
    return;
  }
  started = true;
  const check = async () => {
    try {
      const { lastStartedAt, lastOkAt, detail } = await syncState();
      const now = Date.now();
      const outdated = !!lastOkAt && detail?.version !== SYNC_VERSION;
      const due = !lastOkAt || outdated || now - lastOkAt.getTime() > RUN_EVERY_MS;
      // A filter change re-runs right away, but a run that failed since the
      // last good one still waits RETRY_AFTER_MS before trying again.
      const failedSince =
        !!lastStartedAt && (!lastOkAt || lastStartedAt.getTime() > lastOkAt.getTime() || detail?.complete === false);
      const cooling = (!outdated || failedSince) && !!lastStartedAt && now - lastStartedAt.getTime() < RETRY_AFTER_MS;
      if (due && !cooling) await runAiPolicySync(!lastOkAt ? "first run" : outdated ? "filter updated" : "weekly");
    } catch (e) {
      // Most likely migration 0014 hasn't been run yet.
      console.warn(`${TAG} scheduler check failed:`, (e as Error)?.message);
    }
  };
  setInterval(check, 60 * 60 * 1000);
  setTimeout(check, 4 * 60 * 1000);
  console.log(`${TAG} weekly sync on (LegiScan ≤ ${MAX_PAGES} queries a run)`);
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export interface AiBillRow {
  id: number;
  jurisdiction: string;
  label: string;
  title: string;
  stage: AiBillStage;
  stageLabel: string;
  lastAction: string | null;
  lastActionDate: string | null;
  url: string | null;
  congressUrl: string | null;
  sponsor: string | null;
  cosponsors: number;
}

function congressUrl(b: AiPolicyBill): string | null {
  if (b.jurisdiction !== "US" || !b.billType || !b.billNo || !b.congress) return null;
  const kind: Record<string, string> = {
    hr: "house-bill", s: "senate-bill", hres: "house-resolution", sres: "senate-resolution",
    hjres: "house-joint-resolution", sjres: "senate-joint-resolution",
    hconres: "house-concurrent-resolution", sconres: "senate-concurrent-resolution",
  };
  return `https://www.congress.gov/bill/${b.congress}th-congress/${kind[b.billType] ?? b.billType}/${b.billNo}`;
}

function toRow(b: AiPolicyBill): AiBillRow {
  const sponsor = b.sponsors?.find((s) => s.role === "sponsor");
  return {
    id: b.legiscanBillId,
    jurisdiction: b.jurisdiction,
    label: billLabel(b),
    title: b.title,
    stage: b.stage,
    stageLabel: STAGE_LABEL[b.stage] ?? b.stage,
    lastAction: b.lastAction,
    lastActionDate: b.lastActionDate,
    url: b.url,
    congressUrl: congressUrl(b),
    sponsor: sponsor ? `${plainName(sponsor.name)}${sponsor.party ? ` (${sponsor.party}-${sponsor.state ?? ""})` : ""}` : null,
    cosponsors: b.sponsors?.filter((s) => s.role === "cosponsor").length ?? 0,
  };
}

async function allBills(): Promise<AiPolicyBill[]> {
  return db.select().from(aiPolicyBills);
}

export interface AiOverview {
  ready: boolean;
  lastUpdated: string | null;
  federal: Record<AiBillStage, number> & { total: number };
  states: Record<string, { total: number; enacted: number; passed: number; advancing: number }>;
  stateTotals: { bills: number; enacted: number; statesWithLaws: number; statesWithBills: number };
  recent: AiBillRow[];
  attribution: string;
}

const emptyStages = (): Record<AiBillStage, number> => ({ introduced: 0, advancing: 0, passed: 0, enacted: 0, stalled: 0 });

export async function getAiOverview(): Promise<AiOverview> {
  const [bills, sync] = await Promise.all([allBills(), syncState()]);
  const federal = { ...emptyStages(), total: 0 };
  const states: AiOverview["states"] = {};
  for (const b of bills) {
    if (b.jurisdiction === "US") {
      federal[b.stage] += 1;
      federal.total += 1;
      continue;
    }
    const s = (states[b.jurisdiction] ??= { total: 0, enacted: 0, passed: 0, advancing: 0 });
    s.total += 1;
    if (b.stage === "enacted") s.enacted += 1;
    else if (b.stage === "passed") s.passed += 1;
    else if (b.stage === "advancing") s.advancing += 1;
  }
  const stateRows = Object.values(states);
  const recent = bills
    .filter((b) => b.lastActionDate && b.stage !== "introduced")
    .sort((a, b) => (b.lastActionDate ?? "").localeCompare(a.lastActionDate ?? ""))
    .slice(0, 12)
    .map(toRow);
  return {
    ready: bills.length > 0,
    lastUpdated: sync.lastOkAt?.toISOString() ?? null,
    federal,
    states,
    stateTotals: {
      bills: stateRows.reduce((n, s) => n + s.total, 0),
      enacted: stateRows.reduce((n, s) => n + s.enacted, 0),
      statesWithLaws: stateRows.filter((s) => s.enacted > 0).length,
      statesWithBills: stateRows.filter((s) => s.total > 0).length,
    },
    recent,
    attribution: LEGISCAN_ATTRIBUTION,
  };
}

export async function listAiBills(filter: { jurisdiction?: string; stage?: string; q?: string }): Promise<{ total: number; rows: AiBillRow[] }> {
  let bills = await allBills();
  const j = filter.jurisdiction?.toUpperCase();
  if (j === "STATES") bills = bills.filter((b) => b.jurisdiction !== "US");
  else if (j && j !== "ALL") bills = bills.filter((b) => b.jurisdiction === j);
  if (filter.stage && filter.stage in STAGE_LABEL) bills = bills.filter((b) => b.stage === filter.stage);
  const q = filter.q?.trim().toLowerCase();
  if (q) bills = bills.filter((b) => `${billLabel(b)} ${b.title} ${b.sponsors?.map((s) => `${s.name} ${plainName(s.name)}`).join(" ") ?? ""}`.toLowerCase().includes(q));
  const order: Record<AiBillStage, number> = { enacted: 0, passed: 1, advancing: 2, introduced: 3, stalled: 4 };
  bills.sort((a, b) => order[a.stage] - order[b.stage] || (b.lastActionDate ?? "").localeCompare(a.lastActionDate ?? ""));
  return { total: bills.length, rows: bills.slice(0, 300).map(toRow) };
}

// ─── Engagement score ────────────────────────────────────────────────────────

export interface MemberScore {
  bioguideId: string;
  name: string;
  party: string;
  state: string;
  chamber: string;
  district: number | null;
  imageUrl: string | null;
  score: number;
  band: "Not yet engaged" | "Getting involved" | "Engaged" | "Leading";
  sponsored: number;
  cosponsored: number;
  movedOrLaw: number;
}

// Writing bills counts far more than signing on to them (Andrew, Dec 2026).
// Points: sponsor a bill 15 (a resolution 6); a sponsored bill that moved +8,
// became law +20. Co-sponsor a bill 1 (a resolution 0.5), +2 if it became law,
// with co-sponsorship points capped at 15 — signing on alone tops out around
// "Getting involved". Score = 100 × (1 − e^(−points/45)), at least 1: one
// sponsored bill ≈ 28, two ≈ 49, a sustained record of authorship → 85+.
const CO_POINTS_CAP = 15;
export const SCORE_METHOD =
  "Points from AI bills in the current Congress, weighted toward writing bills: sponsor a bill 15 (a resolution 6); a sponsored bill that moved +8, became law +20. Co-sponsor a bill 1 (a resolution 0.5), +2 if it became law, with co-sponsorships counting for at most 15 points in all. Score = 100 × (1 − e^(−points ÷ 45)), minimum 1. It measures engagement on the public record, not knowledge. Committee work and hearings aren't counted yet.";

function band(score: number): MemberScore["band"] {
  if (score >= 75) return "Leading";
  if (score >= 45) return "Engaged";
  if (score >= 20) return "Getting involved";
  return "Not yet engaged";
}

let scoreCache: { at: number; members: MemberScore[] } | null = null;

function displayName(m: SimpleMember): string {
  const [last, rest] = m.name.split(",").map((s) => s.trim());
  return rest ? `${rest} ${last}` : m.name;
}

// Congress.gov gives full state names ("Oklahoma"); the page uses codes.
const STATE_CODES: Record<string, string> = {
  "district of columbia": "DC", "puerto rico": "PR", guam: "GU", "virgin islands": "VI",
  "american samoa": "AS", "northern mariana islands": "MP",
};
for (const [c, n] of Object.entries(US_STATES)) STATE_CODES[n.toLowerCase()] ??= c;
const stateCodeOf = (name: string) => STATE_CODES[name.toLowerCase()] ?? name;

export async function getMemberScores(): Promise<MemberScore[]> {
  if (scoreCache && Date.now() - scoreCache.at < 60 * 60 * 1000) return scoreCache.members;
  const key = process.env.CONGRESS_API_KEY;
  const roster = key ? await new CongressAPI(key).getCurrentMembersCached().catch(() => [] as SimpleMember[]) : [];
  const bills = (await allBills()).filter((b) => b.jurisdiction === "US" && b.sponsors);
  // p = sponsor points, cp = co-sponsor points (capped below).
  const points = new Map<string, { p: number; cp: number; s: number; c: number; m: number }>();
  for (const b of bills) {
    const res = isResolution(b);
    const moved = b.stage === "advancing" || b.stage === "passed";
    for (const sp of b.sponsors ?? []) {
      const e = points.get(sp.bioguideId) ?? { p: 0, cp: 0, s: 0, c: 0, m: 0 };
      if (sp.role === "sponsor") {
        e.s += 1;
        e.p += res ? 6 : 15;
        if (moved) { e.p += 8; e.m += 1; }
        if (b.stage === "enacted") { e.p += 20; e.m += 1; }
      } else {
        e.c += 1;
        e.cp += res ? 0.5 : 1;
        if (b.stage === "enacted") e.cp += 2;
      }
      points.set(sp.bioguideId, e);
    }
  }
  const members: MemberScore[] = [];
  for (const m of roster) {
    if (m.chamber !== "Senate" && m.chamber !== "House") continue;
    const e = points.get(m.bioguideId) ?? { p: 0, cp: 0, s: 0, c: 0, m: 0 };
    const total = e.p + Math.min(e.cp, CO_POINTS_CAP);
    const score = Math.max(1, Math.round(100 * (1 - Math.exp(-total / 45))));
    members.push({
      bioguideId: m.bioguideId,
      name: displayName(m),
      party: m.party,
      state: stateCodeOf(m.state),
      chamber: m.chamber,
      district: m.district ?? null,
      imageUrl: m.imageUrl ?? null,
      score,
      band: band(score),
      sponsored: e.s,
      cosponsored: e.c,
      movedOrLaw: e.m,
    });
  }
  scoreCache = { at: Date.now(), members };
  return members;
}

export async function getMemberAiBills(bioguideId: string): Promise<{ sponsored: AiBillRow[]; cosponsored: AiBillRow[] }> {
  const bills = (await allBills()).filter((b) => b.jurisdiction === "US" && b.sponsors?.some((s) => s.bioguideId === bioguideId));
  const role = (b: AiPolicyBill) => b.sponsors!.find((s) => s.bioguideId === bioguideId)!.role;
  const byDate = (a: AiBillRow, b: AiBillRow) => (b.lastActionDate ?? "").localeCompare(a.lastActionDate ?? "");
  return {
    sponsored: bills.filter((b) => role(b) === "sponsor").map(toRow).sort(byDate),
    cosponsored: bills.filter((b) => role(b) === "cosponsor").map(toRow).sort(byDate),
  };
}

// ─── Recent AI coverage (SearchAPI, on request) ──────────────────────────────

export interface NewsItem {
  title: string;
  link: string;
  source: string | null;
  date: string | null;
  snippet: string | null;
}

const newsCache = new Map<string, { at: number; items: NewsItem[] }>();
const newsUse = new Map<string, { day: string; n: number }>();
const NEWS_PER_FIRM_PER_DAY = 30;

export class AiAffairsError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function memberAiNews(clientId: string, bioguideId: string): Promise<NewsItem[]> {
  const hit = newsCache.get(bioguideId);
  if (hit && Date.now() - hit.at < 24 * 60 * 60 * 1000) return hit.items;
  const key = process.env.SEARCHAPI_API_KEY;
  if (!key) throw new AiAffairsError("News search isn't set up yet.", 503);
  const member = (await getMemberScores()).find((m) => m.bioguideId === bioguideId);
  if (!member) throw new AiAffairsError("Unknown member.", 404);
  const day = new Date().toISOString().slice(0, 10);
  const use = newsUse.get(clientId);
  const n = use?.day === day ? use.n : 0;
  if (n >= NEWS_PER_FIRM_PER_DAY) throw new AiAffairsError("That's today's limit for coverage lookups. Try again tomorrow.", 429);
  newsUse.set(clientId, { day, n: n + 1 });

  const title = member.chamber === "Senate" ? "Senator" : "Rep.";
  const url = new URL("https://www.searchapi.io/api/v1/search");
  url.searchParams.set("engine", "google_news");
  url.searchParams.set("q", `"${member.name}" ${title} "artificial intelligence" OR AI`);
  url.searchParams.set("api_key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    console.warn(`${TAG} SearchAPI ${res.status}`); // never log the URL: the key is in it
    throw new AiAffairsError("Couldn't search the news right now.", 502);
  }
  const json: any = await res.json();
  const raw: any[] = json?.organic_results ?? json?.news_results ?? json?.top_stories ?? [];
  const items: NewsItem[] = raw
    .filter((r) => r?.title && r?.link)
    .slice(0, 8)
    .map((r) => ({
      title: String(r.title),
      link: String(r.link),
      source: typeof r.source === "string" ? r.source : r.source?.name ?? null,
      date: r.date ?? null,
      snippet: r.snippet ?? null,
    }));
  newsCache.set(bioguideId, { at: Date.now(), items });
  return items;
}
