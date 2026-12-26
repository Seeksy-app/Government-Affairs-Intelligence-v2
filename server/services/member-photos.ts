import { staffDirectoryAvailable } from "@shared/source-policy";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { US_STATES } from "@shared/bill-label";
import { CongressAPI, type SimpleMember } from "./congress-api";

// Official Congress.gov portraits for the Members whose offices appear in the
// staff directory, keyed by the directory's member name ("Marcy Kaptur").
// Matching is conservative — same state and last name, with chamber and
// first name as tiebreaks — and a name that can't be pinned to exactly one Member
// gets no photo rather than someone else's.
const TTL_MS = 12 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
let cache: { photos: Record<string, string>; at: number; ttl: number } | null = null;
let inflight: Promise<Record<string, string>> | null = null;

function norm(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Congress.gov's names for the delegate seats (US_STATES calls DC "Washington D.C.").
const TERRITORIES: Record<string, string> = {
  DC: "District of Columbia",
  PR: "Puerto Rico",
  GU: "Guam",
  VI: "Virgin Islands",
  AS: "American Samoa",
  MP: "Northern Mariana Islands",
};

function sameState(code: string | null, memberState: string): boolean {
  if (!code) return false;
  const c = code.trim().toUpperCase();
  const name = TERRITORIES[c] ?? US_STATES[c];
  return memberState === c || (!!name && norm(memberState) === norm(name));
}

function matchMember(name: string, state: string | null, chamber: string | null, roster: SimpleMember[]): SimpleMember | null {
  const full = norm(name);
  if (!full) return null;
  const tokens = full.split(" ");
  const firstOf = (m: SimpleMember) => norm(m.firstName).split(" ")[0];
  const inState = roster.filter((m) => m.imageUrl && sameState(state, m.state));
  // Exact last name ("… Kaptur"); otherwise the first part of a hyphenated or
  // two-word last name plus the first name ("Sydney Kamlager" → Kamlager-Dove).
  let hits = inState.filter((m) => {
    const last = norm(m.lastName);
    return !!last && (full === last || full.endsWith(` ${last}`));
  });
  if (hits.length === 0) {
    hits = inState.filter((m) => {
      const lastHead = norm(m.lastName).split(" ")[0];
      return !!lastHead && tokens.includes(lastHead) && tokens.includes(firstOf(m));
    });
  }
  // Chamber is a tiebreak, not a filter: a Member who moved chambers keeps
  // their face even while the saved directory still has the old one.
  if (hits.length > 1 && chamber) {
    const same = hits.filter((m) => m.chamber === chamber);
    if (same.length > 0) hits = same;
  }
  if (hits.length > 1) hits = hits.filter((m) => !!firstOf(m) && tokens.includes(firstOf(m)));
  return hits.length === 1 ? hits[0] : null;
}

async function build(): Promise<Record<string, string>> {
  if (!staffDirectoryAvailable) return {};
  const apiKey = process.env.CONGRESS_API_KEY;
  if (!apiKey) return {};
  const roster = await new CongressAPI(apiKey).getCurrentMembersCached();
  if (roster.length === 0) return {};
  const { rows } = await db.execute(sql`
    select distinct current_member_name as name, state, chamber
    from legistorm_staffers
    where is_current_staff and current_member_name is not null
  `);
  const photos: Record<string, string> = {};
  const ambiguous = new Set<string>();
  for (const r of rows as Array<{ name: string; state: string | null; chamber: string | null }>) {
    const m = matchMember(r.name, r.state, r.chamber, roster);
    if (!m?.imageUrl) continue;
    if (photos[r.name] && photos[r.name] !== m.imageUrl) ambiguous.add(r.name);
    photos[r.name] = m.imageUrl;
  }
  for (const n of Array.from(ambiguous)) delete photos[n];
  console.log(`[member-photos] matched ${Object.keys(photos).length} of ${rows.length} directory offices`);
  return photos;
}

export async function getMemberPhotos(): Promise<Record<string, string>> {
  if (cache && Date.now() - cache.at < cache.ttl) return cache.photos;
  if (!inflight) {
    inflight = build()
      .then((photos) => {
        const n = Object.keys(photos).length;
        cache = { photos, at: Date.now(), ttl: n > 0 ? TTL_MS : RETRY_MS };
        return photos;
      })
      .catch((e) => {
        console.error("[member-photos] build failed:", e);
        cache = { photos: cache?.photos ?? {}, at: Date.now(), ttl: RETRY_MS };
        return cache.photos;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
