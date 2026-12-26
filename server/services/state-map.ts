import { staffDirectoryAvailable } from "@shared/source-policy";
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { clientProfiles, contacts, trackedBills } from "@shared/schema";
import { US_STATES, trackedBillLabel, trackedBillUrl, LEGISCAN_ATTRIBUTION } from "@shared/bill-label";
import { CongressAPI, type SimpleMember } from "./congress-api";
import { getWeatherWatch, type WeatherItem } from "./weather-watch";

// The State map (/states): one summary per state for colouring the map, and a
// detail view when a state is clicked. Everything comes from data we already
// hold or free cached sources — the Congress.gov roster (1h cache), the staff
// directory, the firm's own bills and contacts, Weather watch (20-min cache)
// and OpenFEMA declarations for the last 12 months (12h cache). No LegiScan
// calls: state bills show only when the firm tracks them.

export const MAP_STATES: Record<string, string> = { ...US_STATES, DC: "District of Columbia" };

const FEMA_TTL_MS = 12 * 60 * 60 * 1000;
const FEMA_RETRY_MS = 15 * 60 * 1000;
const STAFF_TTL_MS = 12 * 60 * 60 * 1000;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const NAME_TO_CODE: Record<string, string> = {};
for (const [code, name] of Object.entries(MAP_STATES)) NAME_TO_CODE[norm(name)] = code;
NAME_TO_CODE[norm("Washington D.C.")] = "DC";

/** "TX", "tx", "Texas" → "TX"; anything else → null. */
export function stateCode(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const up = s.toUpperCase();
  if (MAP_STATES[up]) return up;
  return NAME_TO_CODE[norm(s)] ?? null;
}

// ─── Shared, cached sources ──────────────────────────────────────────────────

export interface Declaration {
  id: string; // "DR-4963-AL"
  state: string;
  type: "DR" | "EM" | "FM" | string;
  typeLabel: string;
  incident: string;
  title: string;
  date: string;
  url: string;
}

const TYPE_LABEL: Record<string, string> = { DR: "Major disaster", EM: "Emergency", FM: "Fire management" };

let femaCache: { rows: Declaration[]; at: number; ttl: number } | null = null;
let femaInflight: Promise<Declaration[]> | null = null;

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

// FemaWebDisasterDeclarations has one row per declaration and answers in under
// a second; DisasterDeclarationsSummaries has a row per county and took 12–16s
// for a year, past our timeout on Render.
const TYPE_CODE: Record<string, string> = { "Major Disaster": "DR", Emergency: "EM", "Fire Management": "FM" };

async function fetchFemaYear(): Promise<Declaration[]> {
  const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  const url =
    "https://www.fema.gov/api/open/v1/FemaWebDisasterDeclarations" +
    `?$filter=${encodeURIComponent(`declarationDate ge '${since}'`)}` +
    "&$top=1000" +
    "&$select=disasterNumber,stateCode,declarationType,incidentType,disasterName,declarationDate,disasterPageUrl";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    headers: { Accept: "application/json", "User-Agent": "GovernmentAffairs.io state map" },
  });
  if (!res.ok) throw new Error(`OpenFEMA ${res.status}`);
  const json = (await res.json()) as { FemaWebDisasterDeclarations?: any[] };
  const seen = new Map<string, Declaration>();
  for (const d of json.FemaWebDisasterDeclarations ?? []) {
    const code = stateCode(d.stateCode);
    if (!code) continue;
    const type = TYPE_CODE[d.declarationType] ?? String(d.declarationType ?? "");
    const id = `${type}-${d.disasterNumber}-${code}`;
    if (seen.has(id)) continue;
    seen.set(id, {
      id,
      state: code,
      type,
      typeLabel: TYPE_LABEL[type] ?? String(d.declarationType ?? "Declaration"),
      incident: String(d.incidentType ?? ""),
      title: titleCase(String(d.disasterName ?? d.incidentType ?? "Disaster")),
      date: String(d.declarationDate ?? "").slice(0, 10),
      url: String(d.disasterPageUrl ?? `https://www.fema.gov/disaster/${d.disasterNumber}`),
    });
  }
  return Array.from(seen.values());
}

async function femaYear(): Promise<{ rows: Declaration[]; ok: boolean }> {
  if (femaCache && Date.now() - femaCache.at < femaCache.ttl) return { rows: femaCache.rows, ok: femaCache.ttl === FEMA_TTL_MS };
  if (!femaInflight) {
    femaInflight = fetchFemaYear()
      .then((rows) => {
        femaCache = { rows, at: Date.now(), ttl: FEMA_TTL_MS };
        return rows;
      })
      .catch((e) => {
        console.warn("[state-map] OpenFEMA fetch failed:", (e as Error)?.message);
        femaCache = { rows: femaCache?.rows ?? [], at: Date.now(), ttl: FEMA_RETRY_MS };
        return femaCache.rows;
      })
      .finally(() => {
        femaInflight = null;
      });
  }
  const rows = await femaInflight;
  return { rows, ok: femaCache?.ttl === FEMA_TTL_MS };
}

let staffCache: { counts: Record<string, number>; at: number } | null = null;

async function staffByState(): Promise<Record<string, number>> {
  if (!staffDirectoryAvailable) return {};
  if (staffCache && Date.now() - staffCache.at < STAFF_TTL_MS) return staffCache.counts;
  const { rows } = await db.execute(sql`
    select state, count(*)::int as n from legistorm_staffers
    where is_current_staff and state is not null group by state
  `);
  const counts: Record<string, number> = {};
  for (const r of rows as Array<{ state: string; n: number }>) {
    const c = stateCode(r.state);
    if (c) counts[c] = (counts[c] ?? 0) + Number(r.n);
  }
  staffCache = { counts, at: Date.now() };
  return counts;
}

async function roster(): Promise<SimpleMember[]> {
  const key = process.env.CONGRESS_API_KEY;
  if (!key) return [];
  try {
    return await new CongressAPI(key).getCurrentMembersCached();
  } catch (e) {
    console.warn("[state-map] roster unavailable:", (e as Error)?.message);
    return [];
  }
}

async function alerts(clientId: string | null): Promise<WeatherItem[]> {
  try {
    return (await getWeatherWatch(clientId)).items;
  } catch {
    return [];
  }
}

// ─── Firm data ───────────────────────────────────────────────────────────────

async function firmData(clientId: string | null) {
  if (!clientId) return { bills: [], people: [], states: [] as string[] };
  const [bills, people, [profile]] = await Promise.all([
    db.select().from(trackedBills).where(eq(trackedBills.clientId, clientId)),
    db
      .select({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        title: contacts.title,
        organization: contacts.organization,
        state: contacts.state,
        imageUrl: contacts.imageUrl,
      })
      .from(contacts)
      .where(eq(contacts.clientId, clientId)),
    db.select({ states: clientProfiles.states }).from(clientProfiles).where(eq(clientProfiles.clientId, clientId)).limit(1),
  ]);
  return { bills, people, states: (profile?.states ?? []).map((s) => stateCode(s)).filter((s): s is string => !!s) };
}

/** The state a tracked bill belongs to: its legislature, or a federal sponsor's home state. */
function billState(b: { jurisdiction: string; sponsorState: string | null }): string | null {
  if (b.jurisdiction && b.jurisdiction !== "US") return stateCode(b.jurisdiction);
  return stateCode(b.sponsorState);
}

// ─── Summary (map colours) ───────────────────────────────────────────────────

export interface StateSummary {
  senate: string[]; // party letters of the two senators, e.g. ["D","R"]; [] for DC
  house: { D: number; R: number; I: number };
  staff: number;
  bills: number;
  contacts: number;
  disasters: number;
  alerts: number;
  yours: boolean;
}

export interface StateMap {
  updatedAt: string;
  states: Record<string, StateSummary>;
  sourcesOk: { roster: boolean; fema: boolean };
}

export async function getStateMap(clientId: string | null): Promise<StateMap> {
  const [members, staff, fema, items, firm] = await Promise.all([
    roster(),
    staffByState(),
    femaYear(),
    alerts(clientId),
    firmData(clientId),
  ]);
  const states: Record<string, StateSummary> = {};
  for (const code of Object.keys(MAP_STATES)) {
    states[code] = { senate: [], house: { D: 0, R: 0, I: 0 }, staff: staff[code] ?? 0, bills: 0, contacts: 0, disasters: 0, alerts: 0, yours: false };
  }
  for (const m of members) {
    const s = states[stateCode(m.state) ?? ""];
    if (!s) continue;
    const p = m.party === "D" || m.party === "R" ? m.party : "I";
    if (m.chamber === "Senate") s.senate.push(p);
    else if (m.chamber === "House") s.house[p] += 1;
  }
  for (const s of Object.values(states)) s.senate.sort();
  for (const b of firm.bills) {
    const s = states[billState(b) ?? ""];
    if (s) s.bills += 1;
  }
  for (const p of firm.people) {
    const s = states[stateCode(p.state) ?? ""];
    if (s) s.contacts += 1;
  }
  for (const d of fema.rows) states[d.state].disasters += 1;
  for (const it of items) for (const c of it.states) if (states[c]) states[c].alerts += 1;
  for (const c of firm.states) if (states[c]) states[c].yours = true;
  return { updatedAt: new Date().toISOString(), states, sourcesOk: { roster: members.length > 0, fema: fema.ok } };
}

// ─── Detail (one state) ──────────────────────────────────────────────────────

export interface DelegationMember {
  bioguideId: string;
  name: string;
  party: string;
  chamber: "Senate" | "House";
  district: number | null;
  imageUrl: string | null;
  url: string;
}

export interface StateDetail {
  code: string;
  name: string;
  yours: boolean;
  senate: DelegationMember[];
  house: DelegationMember[];
  staff: number;
  bills: Array<{ id: string; label: string; title: string | null; status: string | null; latestAction: string | null; latestActionDate: string | null; url: string; level: "state" | "federal" }>;
  contacts: Array<{ id: string; name: string; title: string | null; organization: string | null; imageUrl: string | null }>;
  contactsTotal: number;
  disasters: Declaration[];
  alerts: Array<Pick<WeatherItem, "id" | "kind" | "title" | "detail" | "impact" | "url" | "source">>;
  legiscanAttribution: string | null;
}

function displayName(m: SimpleMember): string {
  // Congress.gov lists "Kaptur, Marcy" — show "Marcy Kaptur".
  const [last, rest] = m.name.split(",").map((s) => s.trim());
  return rest ? `${rest} ${last}` : m.name;
}

function memberUrl(m: SimpleMember): string {
  const slug = displayName(m).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `https://www.congress.gov/member/${slug}/${m.bioguideId}`;
}

export async function getStateDetail(clientId: string | null, code: string): Promise<StateDetail | null> {
  const c = stateCode(code);
  if (!c) return null;
  const [members, staff, fema, items, firm] = await Promise.all([
    roster(),
    staffByState(),
    femaYear(),
    alerts(clientId),
    firmData(clientId),
  ]);
  const delegation = members
    .filter((m) => stateCode(m.state) === c && (m.chamber === "Senate" || m.chamber === "House"))
    .map<DelegationMember>((m) => ({
      bioguideId: m.bioguideId,
      name: displayName(m),
      party: m.party,
      chamber: m.chamber as "Senate" | "House",
      district: m.district ?? null,
      imageUrl: m.imageUrl ?? null,
      url: memberUrl(m),
    }));
  const senate = delegation.filter((m) => m.chamber === "Senate").sort((a, b) => a.name.localeCompare(b.name));
  const house = delegation.filter((m) => m.chamber === "House").sort((a, b) => (a.district ?? 0) - (b.district ?? 0));

  const bills = firm.bills
    .filter((b) => billState(b) === c)
    .map((b) => ({
      id: b.id,
      label: trackedBillLabel(b),
      title: b.title,
      status: b.status,
      latestAction: b.latestAction,
      latestActionDate: b.latestActionDate,
      url: trackedBillUrl(b),
      level: (b.jurisdiction && b.jurisdiction !== "US" ? "state" : "federal") as "state" | "federal",
    }))
    .sort((a, b) => (b.latestActionDate ?? "").localeCompare(a.latestActionDate ?? ""));

  const people = firm.people.filter((p) => stateCode(p.state) === c);

  return {
    code: c,
    name: MAP_STATES[c],
    yours: firm.states.includes(c),
    senate,
    house,
    staff: staff[c] ?? 0,
    bills,
    contacts: people.slice(0, 12).map((p) => ({
      id: p.id,
      name: `${p.firstName} ${p.lastName}`.trim(),
      title: p.title,
      organization: p.organization,
      imageUrl: p.imageUrl,
    })),
    contactsTotal: people.length,
    disasters: fema.rows.filter((d) => d.state === c).sort((a, b) => b.date.localeCompare(a.date)),
    alerts: items
      .filter((it) => it.states.includes(c))
      .map(({ id, kind, title, detail, impact, url, source }) => ({ id, kind, title, detail, impact, url, source })),
    legiscanAttribution: bills.some((b) => b.level === "state") ? LEGISCAN_ATTRIBUTION : null,
  };
}
