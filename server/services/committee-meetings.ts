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
const FRESH_MIN_AGE_MS = 60 * 1000;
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

type CacheEntry<T> = { at: number; data: T };
const listCache = new Map<string, CacheEntry<CommitteeMeetingSummary[]>>();
const detailCache = new Map<string, CacheEntry<CommitteeMeetingSummary>>();
const inflight = new Map<string, Promise<CommitteeMeetingSummary[]>>();

function summarize(raw: any, chamber: string, congress: number): CommitteeMeetingSummary {
  const videos: any[] = Array.isArray(raw?.videos) ? raw.videos : [];
  const video = videos.find((v) => typeof v?.url === "string" && /youtube\.com|youtu\.be/.test(v.url));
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
    videoUrl: video?.url ?? null,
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
): Promise<CommitteeMeetingSummary[]> {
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
    .slice(0, limit);

  const now = Date.now();
  const detailed = await mapLimit(newest, DETAIL_CONCURRENCY, async (m) => {
    const key = `${congress}:${chamber}:${m.eventId}`;
    const cached = detailCache.get(key);
    // A changed updateDate means Congress.gov edited the meeting (moved,
    // canceled, witnesses added): refetch even inside the TTL.
    if (cached && !fresh && now - cached.at < DETAIL_TTL_MS && cached.data.updateDate === (m.updateDate ?? null)) {
      return cached.data;
    }
    try {
      const r = await fetch(
        `https://api.congress.gov/v3/committee-meeting/${congress}/${chamber}/${m.eventId}?api_key=${apiKey}&format=json`,
      );
      if (!r.ok) return cached?.data ?? summarize(m, chamber, congress);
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
      return summary;
    } catch {
      return cached?.data ?? summarize(m, chamber, congress);
    }
  });

  return detailed.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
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
}): Promise<CommitteeMeetingSummary[]> {
  const { apiKey, chamber, congress, limit } = opts;
  const key = `${congress}:${chamber}:${limit}`;
  const cached = listCache.get(key);
  const age = cached ? Date.now() - cached.at : Infinity;
  const fresh = !!opts.fresh && age > FRESH_MIN_AGE_MS;
  if (cached && !fresh && age < LIST_TTL_MS) return cached.data;

  const pending = inflight.get(key);
  if (pending) return pending;

  const p = loadMeetings(apiKey, chamber, congress, limit, fresh)
    .then((data) => {
      listCache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch((err) => {
      // Serve the last good copy rather than an error when Congress.gov hiccups.
      if (cached) return cached.data;
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
