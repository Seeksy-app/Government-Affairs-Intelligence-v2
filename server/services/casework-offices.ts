// The congressional offices that serve one state, for casework (see
// shared/casework.ts). Receives a state and nothing about the person or their
// case. Names and websites come from Congress.gov; the "Help with a Federal
// Agency" link is read from the office's own house.gov or senate.gov home page.
import { NO_SENATE, ONE_SEAT, STATES, type CaseOffice, type CaseOffices } from "@shared/casework";
import { CongressAPI } from "./congress-api";

type Member = Awaited<ReturnType<CongressAPI["getCurrentMembersCached"]>>[number];

const DAY = 86_400_000;
const PAGE_LIMIT = 1_500_000;

/** Only Congress's own sites are ever opened, and only over https. */
export function officialUrl(raw: string | null | undefined, base?: string): URL | null {
  if (!raw) return null;
  try {
    const u = new URL(raw, base);
    if (u.protocol === "http:") u.protocol = "https:";
    if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
    return /^(?:[a-z0-9-]+\.)+(?:house|senate)\.gov$/i.test(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

async function readHomePage(start: URL): Promise<{ html: string; at: URL } | null> {
  let url = start;
  const signal = AbortSignal.timeout(7_000);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: "manual", signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; link-check)", Accept: "text/html" } });
    if (res.status >= 300 && res.status < 400) {
      const next = officialUrl(res.headers.get("location"), url.href);
      if (!next) return null;
      url = next;
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`office site ${res.status}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < PAGE_LIMIT) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    return { html: Buffer.concat(chunks).toString("utf8"), at: url };
  }
  return null;
}

const LABELS: { test: RegExp; title: string }[] = [
  { test: /\b(?:help|assistance)\s+with\s+(?:a\s+|an\s+|your\s+)?federal\s+agenc(?:y|ies)\b/i, title: "Help with a Federal Agency" },
  { test: /\bcasework\b/i, title: "Casework" },
];

/** The office's own casework link, or null when its home page doesn't show one. */
export function findHelpLink(html: string, at: string): { title: string; url: string } | null {
  const links = Array.from(html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)).map((m) => ({
    href: m[1].replace(/&amp;/g, "&"),
    text: m[2].replace(/<[^>]+>/g, " ").replace(/&(?:nbsp|#160);/g, " ").replace(/\s+/g, " ").trim(),
  }));
  for (const label of LABELS) {
    for (const l of links) {
      if (!label.test.test(l.text)) continue;
      const u = officialUrl(l.href, at);
      // Same office only, and a page of its own rather than a menu toggle.
      if (u && u.hostname.replace(/^www\./, "") === new URL(at).hostname.replace(/^www\./, "") && u.pathname !== "/") return { title: label.title, url: u.href };
    }
  }
  return null;
}

const officeCache = new Map<string, { until: number; value: Promise<Pick<CaseOffice, "website" | "helpPage">> }>();

function officePages(api: CongressAPI, m: Member) {
  const hit = officeCache.get(m.bioguideId);
  if (hit && hit.until > Date.now()) return hit.value;
  const read = async (): Promise<{ pages: Pick<CaseOffice, "website" | "helpPage">; keep: boolean }> => {
    const site = officialUrl((await api.getMemberDetails(m.bioguideId, AbortSignal.timeout(7_000)))?.website);
    if (!site) return { pages: { website: null, helpPage: null }, keep: false };
    try {
      const home = await readHomePage(site);
      const link = home && findHelpLink(home.html, home.at.href);
      // Kept with the link, which may be shown from the cache hours later.
      return { pages: { website: site.href, helpPage: link ? { ...link, checkedAt: new Date().toISOString() } : null }, keep: true };
    } catch (e) {
      console.warn(`[casework] ${site.hostname} not read: ${(e as Error)?.message}`);
      return { pages: { website: site.href, helpPage: null }, keep: false };
    }
  };
  const result = read();
  const entry = { until: Date.now() + DAY, value: result.then((r) => r.pages) };
  officeCache.set(m.bioguideId, entry);
  // A page that didn't load is tried again after ten minutes, not tomorrow.
  result.then((r) => { if (!r.keep) entry.until = Date.now() + 10 * 60_000; }, () => officeCache.delete(m.bioguideId));
  return entry.value;
}

const title = (m: Member, state: string) => (m.chamber === "Senate" ? "Sen." : state === "PR" ? "Resident Commissioner" : NO_SENATE.has(state) ? "Del." : "Rep.");
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

/** `memberId` is the House member the person picked; ignored unless they serve this state. */
export async function officesForState(state: string, memberId?: string | null): Promise<CaseOffices> {
  const key = process.env.CONGRESS_API_KEY;
  if (!key) throw new Error("no Congress.gov key");
  const api = new CongressAPI(key);
  const roster = await api.getRoster();
  const here = roster.members.filter((m) => m.state === STATES[state]);
  const houseList = here.filter((m) => m.chamber === "House").sort((a, b) => (a.district ?? 0) - (b.district ?? 0));
  const senators = here.filter((m) => m.chamber === "Senate").slice(0, 2);
  const house = ONE_SEAT.has(state) ? (houseList.length === 1 ? houseList[0] : null) : (houseList.find((m) => m.bioguideId === memberId) ?? null);
  const build = async (m: Member): Promise<CaseOffice> => ({
    id: m.bioguideId,
    name: `${title(m, state)} ${m.firstName} ${m.lastName}`,
    chamber: m.chamber === "Senate" ? "Senate" : "House",
    district: m.district || null,
    profileUrl: `https://www.congress.gov/member/${slug(m.firstName)}-${slug(m.lastName)}/${m.bioguideId}`,
    ...(await officePages(api, m)),
  });
  const [senateOffices, houseOffice] = await Promise.all([Promise.all(senators.map(build)), house ? build(house) : null]);
  return {
    state,
    senators: senateOffices,
    house: houseOffice,
    houseMembers: houseList.map((m) => ({ id: m.bioguideId, name: `${title(m, state)} ${m.firstName} ${m.lastName}`, district: m.district || null })),
    complete: roster.complete && roster.members.length > 0,
    checkedAt: new Date(roster.fetchedAt).toISOString(),
  };
}
