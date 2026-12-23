// Weather watch — severe weather and disasters that move the political
// calendar: storms that cancel votes and fly-ins, hurricanes and floods that
// lead to FEMA declarations and supplemental funding fights.
//
// Free, official sources (no key needed):
//   - National Weather Service alerts  https://api.weather.gov/alerts/active
//   - National Hurricane Center storms https://www.nhc.noaa.gov/CurrentStorms.json
//   - OpenFEMA disaster declarations   https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries
// Impact lines are fixed, factual rules — no model call, nothing invented.

import { db } from "../db";
import { clientProfiles, contacts, trackedBills } from "@shared/schema";
import { eq } from "drizzle-orm";
import { US_STATES } from "@shared/bill-label";

const USER_AGENT = "GovernmentAffairs.io weather-watch (support@governmentaffairs.io)";
const CACHE_MS = 20 * 60 * 1000;
const RETRY_MS = 2 * 60 * 1000; // after a failed fetch
const FEMA_LOOKBACK_DAYS = 14;

const TERRITORIES: Record<string, string> = { PR: "Puerto Rico", GU: "Guam", VI: "U.S. Virgin Islands", AS: "American Samoa", MP: "Northern Mariana Islands" };
const PLACES: Record<string, string> = { ...US_STATES, ...TERRITORIES };

export type WeatherKind = "capitol" | "tropical" | "disaster" | "severe";

export interface WeatherItem {
  id: string;
  kind: WeatherKind;
  title: string;
  detail: string;
  impact: string;
  states: string[];
  yourStates: string[];
  url: string;
  source: "National Weather Service" | "National Hurricane Center" | "FEMA";
  when: string | null;
}

export interface DcDay {
  name: string;            // "Today", "Tonight", "Saturday"…
  high: number | null;     // °F
  low: number | null;      // °F
  short: string;           // NWS short forecast, e.g. "Chance Light Rain"
  precipChance: number | null;
  hazard: string | null;   // "Snow/ice", "Storms", "Heat", "Cold", "Heavy rain"
}

export interface DcOutlook {
  /** Who produced the forecast; AccuWeather requires visible attribution. */
  provider: "accuweather" | "nws";
  /** AccuWeather's one-line outlook, e.g. "Rain Saturday into Sunday". */
  headline: string | null;
  providerUrl: string | null;
  days: DcDay[];
  federalStatus: { summary: string; message: string; url: string } | null;
  hillNote: string | null;
}

export interface WeatherWatch {
  updatedAt: string;
  dc: DcOutlook | null;
  items: WeatherItem[];
  tracking: Array<{ name: string; classification: string; basin: string; windMph: number; url: string }>;
  yourStates: string[];
  sourcesOk: { nws: boolean; nhc: boolean; fema: boolean };
}

// ─── Raw fetch (shared across firms, cached) ─────────────────────────────────

interface RawData {
  alerts: any[];
  storms: any[];
  declarations: any[];
  dcForecast: any[];      // NWS forecast periods for the Capitol
  accu: any | null;       // AccuWeather 5-day forecast for D.C. (when a key is set)
  opm: any | null;        // OPM D.C.-area operating status
  ok: { nws: boolean; nhc: boolean; fema: boolean };
  fetchedAt: number;
}

// Each source is kept on its own, so one failure is retried soon without
// asking the others again.
interface Source {
  value: any;
  ok: boolean; // did the latest fetch work?
  goodAt: number; // when `value` was fetched (0 = never)
  nextAt: number;
  inflight: Promise<void> | null;
}
const sources = new Map<string, Source>();

/** A source's data: fresh, or the last good copy (null if there is none). */
async function fromSource(name: string, load: () => Promise<any>, retryMs = RETRY_MS): Promise<Source> {
  let s = sources.get(name);
  if (!s) sources.set(name, (s = { value: null, ok: false, goodAt: 0, nextAt: 0, inflight: null }));
  const src = s;
  if (Date.now() >= src.nextAt) {
    src.inflight ??= load()
      .then(
        (value) => {
          src.value = value;
          src.ok = true;
          src.goodAt = Date.now();
          src.nextAt = src.goodAt + CACHE_MS;
        },
        (err) => {
          // Never log the AccuWeather URL: the key is in its query string.
          console.warn(`[weather-watch] ${name} fetch failed:`, (err as Error)?.message);
          src.ok = false;
          src.nextAt = Date.now() + retryMs;
        },
      )
      .finally(() => {
        src.inflight = null;
      });
    await src.inflight;
  }
  return src;
}

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json, application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ─── AccuWeather (optional) ───────────────────────────────────────────────────
// Used for the D.C. forecast when a key is configured on Render; otherwise the
// NWS forecast is used. Accepts common spellings of the setting name.
const ACCU_ENV_NAMES = ["ACCUWEATHER_API_KEY", "ACCU_WEATHER_API_KEY", "ACCUWEATHER_KEY", "ACCUWEATHER_APIKEY", "ACCUWEATHER"];
const CAPITOL_LATLON = "38.8899,-77.0091";
let accuLocationKey: string | null = null;

export function accuWeatherKey(): { name: string; key: string } | null {
  for (const name of ACCU_ENV_NAMES) {
    const key = process.env[name]?.trim();
    if (key) return { name, key };
  }
  return null;
}

export function logWeatherStatus(): void {
  const k = accuWeatherKey();
  console.log(
    k
      ? `[weather-watch] AccuWeather: configured via ${k.name} (D.C. forecast from AccuWeather, NWS fallback)`
      : "[weather-watch] AccuWeather: not configured (D.C. forecast from NWS)",
  );
}

async function fetchAccuWeather(): Promise<any | null> {
  const k = accuWeatherKey();
  if (!k) return null;
  const base = "https://dataservice.accuweather.com";
  const q = `apikey=${encodeURIComponent(k.key)}`;
  if (!accuLocationKey) {
    const loc = await getJson(`${base}/locations/v1/cities/geoposition/search?${q}&q=${CAPITOL_LATLON}`);
    accuLocationKey = loc?.Key ?? null;
    if (!accuLocationKey) throw new Error("no location key for the Capitol");
  }
  return getJson(`${base}/forecasts/v1/daily/5day/${accuLocationKey}?${q}&details=true`);
}

async function fetchRaw(): Promise<RawData> {
  const since = new Date(Date.now() - FEMA_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const femaUrl =
    "https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries" +
    `?$filter=${encodeURIComponent(`declarationDate ge '${since}'`)}` +
    "&$orderby=declarationDate%20desc&$top=200" +
    "&$select=femaDeclarationString,disasterNumber,state,declarationType,incidentType,declarationTitle,declarationDate,designatedArea";

  const [nws, nhc, fema, dcf, opm, accu] = await Promise.all([
    fromSource("NWS", () => getJson("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&severity=Extreme,Severe")),
    fromSource("NHC", () => getJson("https://www.nhc.noaa.gov/CurrentStorms.json")),
    fromSource("FEMA", () => getJson(femaUrl)),
    // Forecast grid for the U.S. Capitol (38.8899, -77.0091 → LWX 98,71).
    fromSource("DC forecast", () => getJson("https://api.weather.gov/gridpoints/LWX/98,71/forecast")),
    fromSource("OPM", () => getJson("https://www.opm.gov/json/operatingstatus.json")),
    // Calls are metered, so no early retry; the NWS forecast fills in.
    fromSource("AccuWeather", fetchAccuWeather, CACHE_MS),
  ]);

  return {
    alerts: nws.value?.features ?? [],
    storms: nhc.value?.activeStorms ?? [],
    declarations: fema.value?.DisasterDeclarationsSummaries ?? [],
    dcForecast: dcf.value?.properties?.periods ?? [],
    opm: opm.value,
    accu: accu.value,
    ok: { nws: nws.ok, nhc: nhc.ok, fema: fema.ok },
    fetchedAt: Math.max(nws.goodAt, nhc.goodAt, fema.goodAt) || Date.now(),
  };
}

// ─── Pure transform (unit-tested) ─────────────────────────────────────────────

const TROPICAL_EVENTS = /hurricane|tropical storm|storm surge|typhoon/i;
// Land-affecting events that plausibly move the political calendar. Routine
// river and coastal flood warnings (several states on any given day) are left
// out as noise; flash floods are kept.
const SEVERE_EVENTS =
  /flash flood emergency|flash flood warning|blizzard|winter storm warning|ice storm|extreme heat|excessive heat|extreme wind|high wind warning|tornado warning|tornado emergency|fire warning|extreme cold/i;

// UGC codes look like "FLZ052" (zone) or "NMC005" (county); marine zones use
// non-state prefixes (ANZ, PHZ, PKZ…), which we ignore.
function statesOf(alert: any): string[] {
  const ugc: string[] = alert?.properties?.geocode?.UGC ?? [];
  const out = new Set<string>();
  for (const code of ugc) {
    const st = code.slice(0, 2);
    if (PLACES[st] && /^[A-Z]{2}[CZ]\d{3}$/.test(code)) out.add(st);
  }
  return Array.from(out);
}

function placeList(states: string[], max = 4): string {
  const names = states.map((s) => (s === "DC" ? "Washington, D.C." : PLACES[s] ?? s));
  return names.length <= max ? names.join(", ") : `${names.slice(0, max).join(", ")} +${names.length - max} more`;
}

function basinOf(bin: string): string {
  if (bin?.startsWith("AT")) return "Atlantic";
  if (bin?.startsWith("EP")) return "Eastern Pacific";
  if (bin?.startsWith("CP")) return "Central Pacific";
  return "Tropics";
}

const CLASSIFICATION: Record<string, string> = {
  HU: "Hurricane", TS: "Tropical Storm", TD: "Tropical Depression", STS: "Subtropical Storm",
  STD: "Subtropical Depression", PTC: "Potential Tropical Cyclone", PC: "Post-tropical Cyclone",
};

const DECLARATION_TYPE: Record<string, { label: string; impact: string }> = {
  DR: {
    label: "Major disaster declared",
    impact:
      "Federal recovery aid flows through FEMA's Disaster Relief Fund; large or repeated disasters drive supplemental funding requests.",
  },
  EM: {
    label: "Emergency declared",
    impact: "Federal support for the response is authorized; emergency declarations often precede a major-disaster request.",
  },
  FM: {
    label: "Fire management assistance",
    impact: "FEMA covers part of the cost of fighting the fire; watch for a follow-on major-disaster request if damage spreads.",
  },
};

function hazardOf(short: string, high: number | null, low: number | null, pop: number | null): string | null {
  if (/snow|sleet|freezing|\bice\b|blizzard|wintry|flurries/i.test(short)) return "Snow/ice";
  if (/thunderstorm|t-storm|severe/i.test(short)) return "Storms";
  if (high !== null && high >= 95) return "Heat";
  if (low !== null && low <= 15) return "Cold";
  // Steady rain with a high chance — not showers or "chance of" wording.
  if (/\brain\b/i.test(short) && !/showers|chance|slight|light|drizzle/i.test(short) && pop !== null && pop >= 70) return "Heavy rain";
  return null;
}

// Four entries: day periods with the following night's low. If the forecast
// starts at night ("Tonight"), that night is its own first entry.
function accuDays(accu: any): DcDay[] {
  const list: any[] = accu?.DailyForecasts ?? [];
  return list.slice(0, 5).map((d, i) => {
    const date = new Date(d.Date);
    const name = i === 0 ? "Today" : date.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" });
    const high = Math.round(d.Temperature?.Maximum?.Value ?? NaN);
    const low = Math.round(d.Temperature?.Minimum?.Value ?? NaN);
    const pop = Math.max(d.Day?.PrecipitationProbability ?? 0, d.Night?.PrecipitationProbability ?? 0) || null;
    const short = d.Day?.IconPhrase ?? "";
    const hi = Number.isFinite(high) ? high : null;
    const lo = Number.isFinite(low) ? low : null;
    return {
      name,
      high: hi,
      low: lo,
      short,
      precipChance: pop,
      hazard: hazardOf(`${short} ${d.Night?.IconPhrase ?? ""}`, hi, lo, pop),
    };
  });
}

export function buildDcOutlook(periods: any[], opm: any | null, accu: any | null = null): DcOutlook | null {
  const fromAccu = accuDays(accu);
  if (fromAccu.length === 0 && (!Array.isArray(periods) || periods.length === 0)) return null;
  const days: DcDay[] = fromAccu.length > 0 ? fromAccu : [];
  let i = 0;
  if (fromAccu.length === 0 && periods[0] && periods[0].isDaytime === false) {
    const p = periods[0];
    const pop = p.probabilityOfPrecipitation?.value ?? null;
    days.push({ name: p.name, high: null, low: p.temperature ?? null, short: p.shortForecast ?? "", precipChance: pop, hazard: hazardOf(p.shortForecast ?? "", null, p.temperature ?? null, pop) });
    i = 1;
  }
  for (; fromAccu.length === 0 && i < periods.length && days.length < 4; i += 2) {
    const day = periods[i];
    const night = periods[i + 1];
    if (!day) break;
    const pop = Math.max(day.probabilityOfPrecipitation?.value ?? 0, night?.probabilityOfPrecipitation?.value ?? 0) || null;
    const high = day.temperature ?? null;
    const low = night?.temperature ?? null;
    days.push({
      name: day.name,
      high,
      low,
      short: day.shortForecast ?? "",
      precipChance: pop,
      hazard: hazardOf(`${day.shortForecast ?? ""} ${night?.shortForecast ?? ""}`, high, low, pop),
    });
  }

  const federalStatus = opm?.StatusSummary
    ? {
        summary: String(opm.StatusSummary),
        message: String(opm.ShortStatusMessage ?? opm.StatusSummary),
        url: String(opm.StatusWebPage ?? opm.Url ?? "https://www.opm.gov/policy-data-oversight/snow-dismissal-procedures/current-status/"),
      }
    : null;

  // One plain line on what the forecast means for the Hill.
  let hillNote: string | null = null;
  const federalOpen = !federalStatus || /^open$/i.test(federalStatus.summary.trim());
  // Most disruptive first: snow/ice closes offices; storms delay flights; heat moves events.
  const hazardRank = ["Snow/ice", "Storms", "Heavy rain", "Heat", "Cold"];
  const hazardDay = days
    .filter((d) => d.hazard)
    .sort((a, b) => hazardRank.indexOf(a.hazard!) - hazardRank.indexOf(b.hazard!))[0];
  if (!federalOpen) {
    hillNote = `Federal offices: ${federalStatus!.summary}. Expect hearings and meetings to move.`;
  } else if (hazardDay?.hazard === "Snow/ice") {
    hillNote = `${hazardDay.name}: snow or ice in the forecast — federal closures and schedule changes are possible; watch OPM.`;
  } else if (hazardDay?.hazard === "Storms") {
    hillNote = `${hazardDay.name}: thunderstorms could delay flights in and out of D.C. — allow slack around fly-ins.`;
  } else if (hazardDay?.hazard === "Heavy rain") {
    hillNote = `${hazardDay.name}: heavy rain could delay flights in and out of D.C. — allow slack around fly-ins.`;
  } else if (hazardDay?.hazard === "Heat") {
    hillNote = `${hazardDay.name}: extreme heat — outdoor events and pressers on the Hill may move indoors.`;
  }

  const provider = fromAccu.length > 0 ? "accuweather" : "nws";
  return {
    provider,
    headline: provider === "accuweather" ? accu?.Headline?.Text ?? null : null,
    providerUrl:
      provider === "accuweather"
        ? accu?.Headline?.Link ?? accu?.DailyForecasts?.[0]?.Link ?? "https://www.accuweather.com"
        : "https://forecast.weather.gov/MapClick.php?lat=38.8899&lon=-77.0091",
    days,
    federalStatus,
    hillNote,
  };
}

export function buildWeatherWatch(raw: RawData, yourStates: string[]): WeatherWatch {
  const mine = new Set(yourStates);
  const items: WeatherItem[] = [];

  const landAlerts = raw.alerts
    .map((a) => ({ a, states: statesOf(a), event: String(a?.properties?.event ?? "") }))
    .filter((x) => x.states.length > 0);

  // 1) Washington, D.C. — anything severe there can cancel votes and fly-ins.
  const dc = landAlerts.filter(
    (x) => x.states.includes("DC") && (SEVERE_EVENTS.test(x.event) || TROPICAL_EVENTS.test(x.event)),
  );
  if (dc.length > 0) {
    const events = Array.from(new Set(dc.map((x) => x.event)));
    const first = dc[0].a.properties;
    items.push({
      id: "capitol",
      kind: "capitol",
      title: `${events.join(" · ")} in Washington`,
      detail: first.headline ?? "",
      impact: "Severe weather in D.C. can cancel votes, postpone hearings and scramble fly-in meetings.",
      states: ["DC"],
      yourStates: [],
      url: "https://www.weather.gov/lwx/",
      source: "National Weather Service",
      when: first.onset ?? first.effective ?? null,
    });
  }

  // 2) Tropical warnings on U.S. land, grouped into one item.
  const tropical = landAlerts.filter((x) => TROPICAL_EVENTS.test(x.event));
  if (tropical.length > 0) {
    const states = Array.from(new Set(tropical.flatMap((x) => x.states))).filter((s) => s !== "DC");
    const events = Array.from(new Set(tropical.map((x) => x.event)));
    const hasWarning = events.some((e) => /warning/i.test(e));
    if (states.length > 0) {
      items.push({
        id: "tropical",
        kind: "tropical",
        title: `${hasWarning ? "Tropical warnings" : "Tropical watches"}: ${placeList(states)}`,
        detail: events.join(" · "),
        impact: `Expect FEMA emergency declarations if it hits; members from ${placeList(states, 3)} may miss votes while at home for the storm.`,
        states,
        yourStates: states.filter((s) => mine.has(s)),
        url: "https://www.nhc.noaa.gov/",
        source: "National Hurricane Center",
        when: tropical[0].a.properties.onset ?? null,
      });
    }
  }

  // 3) FEMA declarations in the last two weeks, one item per declaration.
  const byDecl = new Map<string, any[]>();
  for (const d of raw.declarations) {
    const key = d.femaDeclarationString ?? `${d.state}-${d.disasterNumber}`;
    if (!byDecl.has(key)) byDecl.set(key, []);
    byDecl.get(key)!.push(d);
  }
  const decls = Array.from(byDecl.entries())
    .map(([key, rows]) => ({ key, first: rows[0], areas: rows.length }))
    .sort((a, b) => {
      // Major disasters, then emergencies, then fire grants.
      const rank = (t: string) => (t === "DR" ? 0 : t === "EM" ? 1 : 2);
      return rank(a.first.declarationType) - rank(b.first.declarationType) ||
        String(b.first.declarationDate).localeCompare(String(a.first.declarationDate));
    });
  for (const { key, first, areas } of decls.slice(0, 4)) {
    const t = DECLARATION_TYPE[first.declarationType] ?? { label: "Declaration", impact: "" };
    const title = String(first.declarationTitle ?? first.incidentType ?? "").toLowerCase().replace(/\b\w/g, (c: string) => c.toUpperCase());
    items.push({
      id: `fema-${key}`,
      kind: "disaster",
      title: `${t.label}: ${title} (${PLACES[first.state] ?? first.state})`,
      detail: `${first.incidentType} · ${areas} ${areas === 1 ? "area" : "areas"} · declared ${String(first.declarationDate).slice(0, 10)}`,
      impact: t.impact,
      states: [first.state],
      yourStates: mine.has(first.state) ? [first.state] : [],
      url: `https://www.fema.gov/disaster/${first.disasterNumber}`,
      source: "FEMA",
      when: first.declarationDate ?? null,
    });
  }

  // 4) Other severe land alerts, grouped by event.
  const byEvent = new Map<string, Set<string>>();
  for (const x of landAlerts) {
    if (TROPICAL_EVENTS.test(x.event) || !SEVERE_EVENTS.test(x.event)) continue;
    if (!byEvent.has(x.event)) byEvent.set(x.event, new Set());
    for (const s of x.states) if (s !== "DC") byEvent.get(x.event)!.add(s);
  }
  for (const [event, set] of Array.from(byEvent.entries())) {
    const states = Array.from(set);
    if (states.length === 0) continue;
    items.push({
      id: `severe-${event}`,
      kind: "severe",
      title: `${event}: ${placeList(states)}`,
      detail: "",
      impact: "If damage is serious, governors request federal disaster declarations and delegations press for aid.",
      states,
      yourStates: states.filter((s) => mine.has(s)),
      url: "https://www.weather.gov/",
      source: "National Weather Service",
      when: null,
    });
  }

  // Order: D.C., then anything touching the firm's states, then the rest.
  const order: Record<WeatherKind, number> = { capitol: 0, tropical: 1, disaster: 2, severe: 3 };
  items.sort((a, b) => {
    if (a.kind === "capitol" || b.kind === "capitol") return order[a.kind] - order[b.kind];
    return (b.yourStates.length > 0 ? 1 : 0) - (a.yourStates.length > 0 ? 1 : 0) || order[a.kind] - order[b.kind];
  });

  const tracking = raw.storms
    .filter((s) => /^(AT|CP)/.test(s.binNumber ?? "")) // basins that reach U.S. states
    .map((s) => ({
      name: s.name,
      classification: CLASSIFICATION[s.classification] ?? s.classification,
      basin: basinOf(s.binNumber),
      windMph: Math.round(Number(s.intensity ?? 0) * 1.15078),
      url: s.publicAdvisory?.url ?? "https://www.nhc.noaa.gov/",
    }));

  return {
    updatedAt: new Date(raw.fetchedAt).toISOString(),
    dc: buildDcOutlook(raw.dcForecast ?? [], raw.opm ?? null, raw.accu ?? null),
    items: items.slice(0, 6),
    tracking,
    yourStates,
    sourcesOk: raw.ok,
  };
}

// ─── Firm context ─────────────────────────────────────────────────────────────

// "Your states": states chosen at onboarding, tracked state bills, and
// contacts' states.
async function firmStates(clientId: string): Promise<string[]> {
  const [bills, people, [profile]] = await Promise.all([
    db.select({ j: trackedBills.jurisdiction }).from(trackedBills).where(eq(trackedBills.clientId, clientId)),
    db.select({ s: contacts.state }).from(contacts).where(eq(contacts.clientId, clientId)),
    db.select({ states: clientProfiles.states }).from(clientProfiles).where(eq(clientProfiles.clientId, clientId)).limit(1),
  ]);
  const out = new Set<string>();
  for (const s of profile?.states ?? []) if (PLACES[s]) out.add(s);
  for (const b of bills) if (b.j && b.j !== "US" && PLACES[b.j]) out.add(b.j);
  for (const p of people) {
    const s = (p.s ?? "").trim().toUpperCase();
    if (PLACES[s]) out.add(s);
  }
  return Array.from(out).sort();
}

export async function getWeatherWatch(clientId: string | null): Promise<WeatherWatch> {
  const [raw, states] = await Promise.all([fetchRaw(), clientId ? firmStates(clientId) : Promise.resolve([])]);
  return buildWeatherWatch(raw, states);
}
