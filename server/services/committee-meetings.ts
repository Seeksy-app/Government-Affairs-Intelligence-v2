// Committee meetings for the Hearings page, from the Congress.gov v3 API.
//
// The list endpoint only knows each meeting's id and *update* date (its
// fromDateTime/toDateTime filters are on updateDate, not the meeting date),
// and it sorts by update. Taking "the 30 most recently updated" mixed old
// hearings that just got a transcript in with next week's schedule. Event
// ids are assigned when a meeting is noticed, so the highest ids are the
// newest meetings: we list everything touched in the last ~75 days, keep the
// highest ids, fetch their details (cached), and sort by meeting date.

const LIST_LOOKBACK_DAYS = 75;
const LIST_TTL_MS = 10 * 60 * 1000;
const DETAIL_TTL_MS = 30 * 60 * 1000;
const PARTIAL_TTL_MS = 60 * 1000;
const FRESH_MIN_AGE_MS = 60 * 1000;
// Fetch details for a few more meetings than we return, so a burst of
// recently held meetings can't push next week's hearings out of the list.
const EXTRA_CANDIDATES = 20;
const DETAIL_CONCURRENCY = 8;

export type CommitteeMeetingSummary = {
  eventId: number;
  chamber: string;
  congress: number;
  type: string | null;
  meetingStatus: string | null;
  date: string | null;
  updateDate: string | null;
  title: string | null;
  location: { room?: string; building?: string } | null;
  committees: Array<{ name: string; systemCode?: string }>;
  witnesses: Array<{ name: string; position?: string; organization?: string }>;
  /** Public video link (YouTube) when the committee posted one. */
  videoUrl: string | null;
  documentCount: number;
  hasTranscript: boolean;
};

export type CommitteeMeetingsResult = {
  meetings: CommitteeMeetingSummary[];
  /** True when Congress.gov failed and this is the last good copy. */
  stale: boolean;
};

type CacheEntry<T> = { at: number; data: T; ttl?: number; stale?: boolean };
const listCache = new Map<string, CacheEntry<CommitteeMeetingSummary[]>>();
const detailCache = new Map<string, CacheEntry<CommitteeMeetingSummary>>();
const inflight = new Map<string, Promise<CommitteeMeetingsResult>>();

const etDayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD in Eastern time, built from parts so the locale pattern can't change it. */
export function etDayKey(date: Date): string {
  const parts = etDayParts.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function videoLink(videos: any[]): string | null {
  const hostOf = (u: unknown) => {
    if (typeof u !== "string") return null;
    try {
      const url = new URL(u);
      return url.protocol === "https:" ? url.hostname.toLowerCase() : null;
    } catch {
      return null;
    }
  };
  const isYouTube = (h: string) => h === "youtu.be" || h === "youtube.com" || h.endsWith(".youtube.com");
  const isCongress = (h: string) => h === "congress.gov" || h.endsWith(".congress.gov");
  const yt = videos.find((v) => {
    const h = hostOf(v?.url);
    return h && isYouTube(h);
  });
  if (yt) return yt.url;
  const cg = videos.find((v) => {
    const h = hostOf(v?.url);
    return h && isCongress(h);
  });
  return cg ? cg.url : null;
}

function summarize(raw: any, chamber: string, congress: number): CommitteeMeetingSummary {
  const videos: any[] = Array.isArray(raw?.videos) ? raw.videos : [];
  const docs =
    (Array.isArray(raw?.meetingDocuments) ? raw.meetingDocuments.length : 0) +
    (Array.isArray(raw?.witnessDocuments) ? raw.witnessDocuments.length : 0);
  return {
    eventId: Number(raw?.eventId),
    chamber: String(raw?.chamber || chamber),
    congress: Number(raw?.congress || congress),
    type: raw?.type ?? null,
    meetingStatus: raw?.meetingStatus ?? null,
    date: raw?.date ?? null,
    updateDate: raw?.updateDate ?? null,
    title: raw?.title ?? null,
    location: raw?.location
      ? { room: raw.location.room || undefined, building: raw.location.building || undefined }
      : null,
    committees: (Array.isArray(raw?.committees) ? raw.committees : [])
      .filter((c: any) => c?.name)
      .map((c: any) => ({ name: String(c.name), systemCode: c.systemCode || undefined })),
    witnesses: (Array.isArray(raw?.witnesses) ? raw.witnesses : [])
      .filter((w: any) => w?.name)
      .map((w: any) => ({
        name: String(w.name),
        position: w.position || undefined,
        organization: w.organization || undefined,
      })),
    videoUrl: videoLink(videos),
    documentCount: docs,
    hasTranscript: Array.isArray(raw?.hearingTranscript) && raw.hearingTranscript.length > 0,
  };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

async function loadMeetings(
  apiKey: string,
  chamber: string,
  congress: number,
  limit: number,
  fresh: boolean,
): Promise<{ meetings: CommitteeMeetingSummary[]; failures: number }> {
  const since = new Date(Date.now() - LIST_LOOKBACK_DAYS * 86400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const listUrl =
    `https://api.congress.gov/v3/committee-meeting/${congress}/${chamber}` +
    `?api_key=${apiKey}&limit=250&format=json&fromDateTime=${since}`;
  const listRes = await fetch(listUrl);
  if (!listRes.ok) throw new Error(`Congress API error: ${listRes.status}`);
  const listData = await listRes.json();
  const ids: any[] = Array.isArray(listData?.committeeMeetings) ? listData.committeeMeetings : [];

  const newest = ids
    .filter((m) => Number.isFinite(Number(m?.eventId)))
    .sort((a, b) => Number(b.eventId) - Number(a.eventId))
    .slice(0, limit + EXTRA_CANDIDATES);

  const now = Date.now();
  // A failed detail call falls back to our earlier copy of that meeting, or
  // is left out when we have none (a list record has no meeting date, so it
  // would pose as "date to be announced"). Either way it counts as a failure:
  // the list is cached briefly so it gets retried, and flagged stale.
  type Loaded = { summary: CommitteeMeetingSummary | null; failed: boolean };
  const detailed = await mapLimit(newest, DETAIL_CONCURRENCY, async (m): Promise<Loaded> => {
    const key = `${congress}:${chamber}:${m.eventId}`;
    const cached = detailCache.get(key);
    // A changed updateDate means Congress.gov edited the meeting (moved,
    // canceled, witnesses added): refetch even inside the TTL.
    if (cached && !fresh && now - cached.at < DETAIL_TTL_MS && cached.data.updateDate === (m.updateDate ?? null)) {
      return { summary: cached.data, failed: false };
    }
    try {
      const r = await fetch(
        `https://api.congress.gov/v3/committee-meeting/${congress}/${chamber}/${m.eventId}?api_key=${apiKey}&format=json`,
      );
      if (!r.ok) return { summary: cached?.data ?? null, failed: true };
      const body = await r.json();
      const summary = summarize(body?.committeeMeeting ?? m, chamber, congress);
      detailCache.delete(key);
      detailCache.set(key, { at: Date.now(), data: summary });
      // Map keeps insertion order, so the first keys are the stalest.
      while (detailCache.size > 400) {
        const oldest = detailCache.keys().next().value;
        if (oldest === undefined) break;
        detailCache.delete(oldest);
      }
      return { summary, failed: false };
    } catch {
      return { summary: cached?.data ?? null, failed: true };
    }
  });

  const ok = detailed.map((d) => d.summary).filter((m): m is CommitteeMeetingSummary => m !== null);
  const failures = detailed.filter((d) => d.failed).length;
  // Every detail call failed: that's an outage, not an empty schedule.
  if (newest.length > 0 && ok.length === 0) throw new Error("Congress API error: all meeting details failed");

  // Everything from today on (or not yet dated) comes first; recent past
  // meetings fill the remaining slots, newest first.
  const today = etDayKey(new Date());
  const isAhead = (m: CommitteeMeetingSummary) => {
    if (!m.date) return true;
    const d = new Date(m.date);
    return Number.isNaN(d.getTime()) || etDayKey(d) >= today;
  };
  const ahead = ok.filter(isAhead).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  const past = ok.filter((m) => !isAhead(m)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const picked = [...ahead, ...past].slice(0, limit);

  return {
    meetings: picked.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999")),
    failures,
  };
}

/**
 * The newest committee meetings for one chamber, sorted by meeting date
 * (earliest first). Cached for 10 minutes per chamber; `fresh` skips the
 * cache unless it is under a minute old, so a Refresh button can't fan out
 * dozens of Congress.gov calls on every click.
 */
export async function getCommitteeMeetings(opts: {
  apiKey: string;
  chamber: string;
  congress: number;
  limit: number;
  fresh?: boolean;
}): Promise<CommitteeMeetingsResult> {
  const { apiKey, chamber, congress, limit } = opts;
  const key = `${congress}:${chamber}:${limit}`;
  const cached = listCache.get(key);
  const age = cached ? Date.now() - cached.at : Infinity;
  const fresh = !!opts.fresh && age > FRESH_MIN_AGE_MS;
  if (cached && !fresh && age < (cached.ttl ?? LIST_TTL_MS)) return { meetings: cached.data, stale: !!cached.stale };

  const pending = inflight.get(key);
  if (pending) return pending;

  const p = loadMeetings(apiKey, chamber, congress, limit, fresh)
    .then(({ meetings, failures }) => {
      const partial = failures > 0;
      listCache.set(key, { at: Date.now(), data: meetings, ttl: partial ? PARTIAL_TTL_MS : LIST_TTL_MS, stale: partial });
      if (partial) console.warn(`[hearings] ${failures} ${chamber} meeting detail(s) failed; retrying in 1 min`);
      return { meetings, stale: partial };
    })
    .catch((err) => {
      // Serve the last good copy rather than an error when Congress.gov
      // hiccups, flagged so the page can say the refresh didn't work.
      if (cached) {
        console.warn(`[hearings] ${chamber} list load failed; serving last good copy:`, (err as Error)?.message);
        return { meetings: cached.data, stale: true };
      }
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
