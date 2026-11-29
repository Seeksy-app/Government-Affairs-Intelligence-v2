import { db } from "../db";
import { legistormStaffers, legistormSyncLog } from "@shared/schema";
import { eq, ilike, or, and, sql, desc, count, inArray, notInArray } from "drizzle-orm";

const BASE_URL = "https://api.legistorm.com/v2.019.10/congress";

interface LegiStormPosition {
  id: number;
  is_current: boolean;
  position_type: string;
  position_title: string;
  start_date: string | null;
  end_date: string | null;
  is_on_leave: boolean;
  member: {
    member_id: number;
    profile: {
      id: number;
      first_name: string;
      last_name: string;
      preferred_first_name: string;
      preferred_last_name: string;
      gender: string;
    };
    state_id: string;
    district_no: number | null;
    office_type_id: string;
    party: string;
  } | null;
  office: {
    office_id: number;
    name: string;
  } | null;
  updated_at: string;
}

interface LegiStormStaffResponse {
  staff: {
    id: number;
    first_name: string;
    last_name: string;
    suffix: string;
    preferred_first_name: string;
    preferred_last_name: string;
    gender: string;
    bio_details: {
      dob: string | null;
      party_name: string | null;
      race_name: string | null;
      [key: string]: any;
    };
  };
  staff_emails: Array<{
    id: number;
    contact_string: string;
    contact_type: string;
    updated_at: string;
  }>;
  office_member_addresses: Array<{
    id: number;
    is_main: boolean;
    title: string;
    address1: string;
    address2: string;
    city: string;
    zip: string;
    state_id: string;
    phone: string;
    fax: string;
    office: { office_id: number; name: string } | null;
    member: {
      member_id: number;
      profile: {
        id: number;
        first_name: string;
        last_name: string;
        preferred_first_name: string;
        preferred_last_name: string;
        gender: string;
      };
      state_id: string;
      district_no: number | null;
      office_type_id: string;
      party: string;
    } | null;
    updated_at: string;
  }>;
  positions: LegiStormPosition[];
}

// Sync log ids being worked on by THIS process. cleanupStaleSyncs() leaves
// these alone, so a long sync isn't marked "interrupted" while it is still
// running (it only checks how long ago the row started).
const activeSyncIds = new Set<string>();

function getApiKey(): string {
  const key = process.env.LEGISTORM_API_KEY;
  if (!key) throw new Error("LEGISTORM_API_KEY not configured");
  return key;
}

async function apiCall(endpoint: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(`${BASE_URL}${endpoint}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const response = await fetch(url.toString(), {
    headers: { "X-API-KEY": getApiKey() },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LegiStorm API error ${response.status}: ${text}`);
  }

  return response.json();
}

function getChamberFromOfficeType(officeTypeId: string | undefined): string | null {
  if (!officeTypeId) return null;
  if (officeTypeId === "HM" || officeTypeId === "HC") return "House";
  if (officeTypeId === "SM" || officeTypeId === "SC") return "Senate";
  return null;
}

function parseStaffResponse(item: LegiStormStaffResponse) {
  const staff = item.staff;
  const preferredFirst = staff.preferred_first_name || staff.first_name;
  const preferredLast = staff.preferred_last_name || staff.last_name;
  const fullName = `${preferredFirst} ${preferredLast}`.trim();

  const workEmail = item.staff_emails?.find(e => e.contact_type?.includes("work"))?.contact_string || 
                    item.staff_emails?.[0]?.contact_string || null;

  const mainAddress = item.office_member_addresses?.find(a => a.is_main) || item.office_member_addresses?.[0];
  const phone = mainAddress?.phone || null;
  const officeAddress = mainAddress
    ? [mainAddress.address1, mainAddress.address2, `${mainAddress.city}, ${mainAddress.state_id} ${mainAddress.zip}`]
        .filter(Boolean).join(", ")
    : null;

  const currentPosition = item.positions?.find(p => p.is_current);
  const currentTitle = currentPosition?.position_title || null;

  let currentMemberName: string | null = null;
  let currentMemberId: number | null = null;
  let currentOffice: string | null = null;
  let chamber: string | null = null;
  let state: string | null = null;
  let district: number | null = null;
  let party: string | null = staff.bio_details?.party_name || null;

  if (currentPosition?.member) {
    const m = currentPosition.member;
    const mFirst = m.profile.preferred_first_name || m.profile.first_name;
    const mLast = m.profile.preferred_last_name || m.profile.last_name;
    currentMemberName = `${mFirst} ${mLast}`.trim();
    currentMemberId = m.member_id;
    chamber = getChamberFromOfficeType(m.office_type_id);
    state = m.state_id || null;
    district = m.district_no || null;
    if (!party) party = m.party || null;
    currentOffice = `Office of ${currentMemberName}`;
  } else if (currentPosition?.office) {
    currentOffice = currentPosition.office.name;
  }

  if (!chamber && mainAddress?.member) {
    chamber = getChamberFromOfficeType(mainAddress.member.office_type_id);
  }

  const positions = (item.positions || []).map(p => ({
    id: p.id,
    title: p.position_title,
    isCurrent: p.is_current,
    startDate: p.start_date || null,
    endDate: p.end_date || null,
    memberName: p.member
      ? `${p.member.profile.preferred_first_name || p.member.profile.first_name} ${p.member.profile.preferred_last_name || p.member.profile.last_name}`.trim()
      : null,
    memberId: p.member?.member_id || null,
    officeName: p.office?.name || null,
    officeId: p.office?.office_id || null,
    chamber: p.member ? getChamberFromOfficeType(p.member.office_type_id) : null,
    state: p.member?.state_id || null,
    district: p.member?.district_no || null,
  }));

  return {
    legistormId: staff.id,
    firstName: staff.first_name,
    lastName: staff.last_name,
    preferredFirstName: staff.preferred_first_name || null,
    preferredLastName: staff.preferred_last_name || null,
    fullName,
    gender: staff.gender || null,
    party,
    race: staff.bio_details?.race_name || null,
    email: workEmail,
    phone,
    officeAddress,
    currentTitle,
    currentOffice,
    currentMemberName,
    currentMemberId,
    chamber,
    state,
    district,
    isCurrentStaff: item.positions?.some(p => p.is_current) ?? true,
    positions,
    lastUpdatedFromApi: new Date(),
  };
}

export async function syncStaffers(options: {
  updatedFrom: string;
  updatedTo: string;
  onProgress?: (processed: number, page: number) => void | Promise<void>;
  startPage?: number;
}): Promise<{ created: number; updated: number; processed: number }> {
  const { updatedFrom, updatedTo, onProgress, startPage } = options;
  let page = startPage || 1;
  const limit = 500;
  let created = 0;
  let updated = 0;
  let processed = 0;
  let hasMore = true;

  while (hasMore) {
    const data: LegiStormStaffResponse[] = await apiCall("/staff/list", {
      updated_from: updatedFrom,
      updated_to: updatedTo,
      limit: limit.toString(),
      page: page.toString(),
    });

    if (!data || !Array.isArray(data) || data.length === 0) {
      hasMore = false;
      break;
    }

    const batch: any[] = [];
    for (const item of data) {
      try {
        batch.push(parseStaffResponse(item));
      } catch (err) {
        console.error(`Error parsing staffer ${item.staff?.id}:`, err);
      }
    }

    if (batch.length > 0) {
      try {
        await db.insert(legistormStaffers)
          .values(batch)
          .onConflictDoUpdate({
            target: legistormStaffers.legistormId,
            set: {
              firstName: sql`excluded.first_name`,
              lastName: sql`excluded.last_name`,
              preferredFirstName: sql`excluded.preferred_first_name`,
              preferredLastName: sql`excluded.preferred_last_name`,
              fullName: sql`excluded.full_name`,
              gender: sql`excluded.gender`,
              race: sql`excluded.race`,
              party: sql`excluded.party`,
              email: sql`excluded.email`,
              phone: sql`excluded.phone`,
              officeAddress: sql`excluded.office_address`,
              currentTitle: sql`excluded.current_title`,
              currentOffice: sql`excluded.current_office`,
              currentMemberName: sql`excluded.current_member_name`,
              currentMemberId: sql`excluded.current_member_id`,
              chamber: sql`excluded.chamber`,
              state: sql`excluded.state`,
              district: sql`excluded.district`,
              isCurrentStaff: sql`excluded.is_current_staff`,
              positions: sql`excluded.positions`,
              lastUpdatedFromApi: sql`excluded.last_updated_from_api`,
            },
          });
        processed += batch.length;
      } catch (batchErr) {
        console.error(`Batch insert failed on page ${page}, falling back to individual inserts`);
        for (const parsed of batch) {
          try {
            const existing = await db.select({ id: legistormStaffers.id }).from(legistormStaffers)
              .where(eq(legistormStaffers.legistormId, parsed.legistormId))
              .limit(1);

            if (existing.length > 0) {
              await db.update(legistormStaffers)
                .set(parsed)
                .where(eq(legistormStaffers.legistormId, parsed.legistormId));
              updated++;
            } else {
              await db.insert(legistormStaffers).values(parsed);
              created++;
            }
            processed++;
          } catch (err) {
            console.error(`Error processing individual staffer:`, err);
          }
        }
      }
    }

    await onProgress?.(processed, page);

    if (data.length < limit) {
      hasMore = false;
    } else {
      page++;
      await new Promise(r => setTimeout(r, 300));
    }
  }

  return { created, updated, processed };
}

export async function runFullSync(resumeFromPage?: number, existingLogId?: string): Promise<{ logId: string }> {
  let logId: string;
  
  if (existingLogId) {
    logId = existingLogId;
    await db.update(legistormSyncLog)
      .set({ status: "running", errorMessage: null })
      .where(eq(legistormSyncLog.id, existingLogId));
  } else {
    const [log] = await db.insert(legistormSyncLog).values({
      syncType: "full",
      status: "running",
    }).returning();
    logId = log.id;
  }

  activeSyncIds.add(logId);
  (async () => {
    try {
      const result = await syncStaffers({
        updatedFrom: "2020-01-01",
        updatedTo: new Date().toISOString().split("T")[0],
        startPage: resumeFromPage || 1,
        onProgress: async (processed, page) => {
          await db.update(legistormSyncLog)
            .set({ recordsProcessed: processed, lastPage: page })
            .where(eq(legistormSyncLog.id, logId));
        },
      });

      await db.update(legistormSyncLog)
        .set({
          status: "completed",
          recordsProcessed: result.processed,
          recordsCreated: result.created,
          recordsUpdated: result.updated,
          completedAt: new Date(),
        })
        .where(eq(legistormSyncLog.id, logId));
      console.log(`Full sync completed: ${result.processed} staffers processed`);
    } catch (error: any) {
      await db.update(legistormSyncLog)
        .set({
          status: "failed",
          errorMessage: error.message || "Unknown error",
          completedAt: new Date(),
        })
        .where(eq(legistormSyncLog.id, logId));
      console.error(`Full sync failed:`, error.message);
    } finally {
      activeSyncIds.delete(logId);
    }
  })();

  return { logId };
}

export async function resumeInterruptedSync(): Promise<boolean> {
  const interrupted = await db.select().from(legistormSyncLog)
    .where(eq(legistormSyncLog.status, "running"))
    .orderBy(desc(legistormSyncLog.startedAt))
    .limit(1);

  if (interrupted.length > 0) {
    const sync = interrupted[0];
    const resumePage = (sync.lastPage || 0) + 1;
    console.log(`Resuming interrupted ${sync.syncType} sync from page ${resumePage} (${sync.recordsProcessed || 0} already processed)`);
    
    if (sync.syncType === "full") {
      await runFullSync(resumePage, sync.id);
    } else {
      await db.update(legistormSyncLog)
        .set({ status: "failed", errorMessage: "Interrupted by server restart", completedAt: new Date() })
        .where(eq(legistormSyncLog.id, sync.id));
    }
    return true;
  }

  const totalStaffers = await db.select({ count: sql<number>`count(*)` }).from(legistormStaffers);
  const count = Number(totalStaffers[0]?.count || 0);
  
  if (count < 10000) {
    const lastCompleted = await db.select().from(legistormSyncLog)
      .where(eq(legistormSyncLog.status, "completed"))
      .orderBy(desc(legistormSyncLog.completedAt))
      .limit(1);
    
    const lastFailed = await db.select().from(legistormSyncLog)
      .where(eq(legistormSyncLog.status, "failed"))
      .orderBy(desc(legistormSyncLog.completedAt))
      .limit(1);

    const needsSync = !lastCompleted.length || 
      (lastFailed.length && lastFailed[0].errorMessage?.includes("restart"));
    
    if (needsSync) {
      console.log(`Database has only ${count} staffers, auto-starting full sync...`);
      await runFullSync();
      return true;
    }
  }

  return false;
}

export type IncrementalSyncResult =
  | { ok: true; processed: number; updatedFrom: string }
  | { ok: false; error: string };

// Starts an incremental sync (staffers LegiStorm changed since the last
// completed sync, minus a day of overlap) and returns right away. `done`
// settles when the sync finishes; it never rejects.
export async function runIncrementalSync(): Promise<{ logId: string; done: Promise<IncrementalSyncResult> }> {
  const lastSync = await db.select().from(legistormSyncLog)
    .where(eq(legistormSyncLog.status, "completed"))
    .orderBy(desc(legistormSyncLog.completedAt))
    .limit(1);

  const updatedFrom = lastSync.length > 0 && lastSync[0].completedAt
    ? new Date(lastSync[0].completedAt.getTime() - 86400000).toISOString().split("T")[0]
    : "2020-01-01";

  const [log] = await db.insert(legistormSyncLog).values({
    syncType: "incremental",
    status: "running",
  }).returning();

  activeSyncIds.add(log.id);
  const done = (async (): Promise<IncrementalSyncResult> => {
    try {
      const result = await syncStaffers({
        updatedFrom,
        updatedTo: new Date().toISOString().split("T")[0],
        onProgress: async (processed, page) => {
          await db.update(legistormSyncLog)
            .set({ recordsProcessed: processed, lastPage: page })
            .where(eq(legistormSyncLog.id, log.id));
        },
      });

      await db.update(legistormSyncLog)
        .set({
          status: "completed",
          recordsProcessed: result.processed,
          recordsCreated: result.created,
          recordsUpdated: result.updated,
          completedAt: new Date(),
        })
        .where(eq(legistormSyncLog.id, log.id));
      return { ok: true, processed: result.processed, updatedFrom };
    } catch (error: any) {
      const message = error?.message || "Unknown error";
      await db.update(legistormSyncLog)
        .set({
          status: "failed",
          errorMessage: message,
          completedAt: new Date(),
        })
        .where(eq(legistormSyncLog.id, log.id))
        .catch((err) => console.error("[legistorm] could not record failed sync:", err));
      return { ok: false, error: message };
    } finally {
      activeSyncIds.delete(log.id);
    }
  })();

  return { logId: log.id, done };
}

// Callers that start syncs (the scheduler, the admin routes) hold a claim
// from before they check until their sync is registered or, for the
// scheduler, until its whole run (incl. the retired pass) is done. The
// claim is taken synchronously, so two callers in this process can't both
// pass the check. (Render runs one instance; a deploy overlap is brief.)
let syncClaims = 0;

// Claims the one sync slot. Returns a release function, or null when a
// sync is already running or claimed.
export async function claimSyncSlot(): Promise<(() => void) | null> {
  if (syncClaims > 0 || activeSyncIds.size > 0) return null;
  syncClaims++;
  let released = false;
  const release = () => {
    if (!released) { released = true; syncClaims--; }
  };
  try {
    await cleanupStaleSyncs();
    const running = await db.select({ id: legistormSyncLog.id }).from(legistormSyncLog)
      .where(eq(legistormSyncLog.status, "running"))
      .limit(1);
    if (running.length > 0) { release(); return null; }
    return release;
  } catch (err) {
    release();
    throw err;
  }
}

// True when a sync is in progress or claimed, in this process or (per the
// sync log) anywhere else. Clears stale "running" rows first.
export async function isSyncRunning(): Promise<boolean> {
  if (syncClaims > 0 || activeSyncIds.size > 0) return true;
  await cleanupStaleSyncs();
  const running = await db.select({ id: legistormSyncLog.id }).from(legistormSyncLog)
    .where(eq(legistormSyncLog.status, "running"))
    .limit(1);
  return running.length > 0;
}

export async function searchLegistormStaffers(query: string, filters?: {
  chamber?: string;
  state?: string;
  party?: string;
  limit?: number;
  offset?: number;
}) {
  const conditions = [];

  if (query && query.trim()) {
    const searchTerm = `%${query.trim()}%`;
    conditions.push(
      or(
        ilike(legistormStaffers.fullName, searchTerm),
        ilike(legistormStaffers.currentTitle, searchTerm),
        ilike(legistormStaffers.currentOffice, searchTerm),
        ilike(legistormStaffers.currentMemberName, searchTerm),
        ilike(legistormStaffers.email, searchTerm),
      )!
    );
  }

  if (filters?.chamber && filters.chamber !== "all") {
    conditions.push(eq(legistormStaffers.chamber, filters.chamber));
  }
  if (filters?.state && filters.state !== "all") {
    conditions.push(eq(legistormStaffers.state, filters.state));
  }
  if (filters?.party && filters.party !== "all") {
    conditions.push(ilike(legistormStaffers.party, `%${filters.party}%`));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const limit = filters?.limit || 50;
  const offset = filters?.offset || 0;

  const [results, totalResult] = await Promise.all([
    db.select().from(legistormStaffers)
      .where(whereClause)
      .orderBy(legistormStaffers.fullName)
      .limit(limit)
      .offset(offset),
    db.select({ count: count() }).from(legistormStaffers)
      .where(whereClause),
  ]);

  return {
    staffers: results,
    total: totalResult[0]?.count || 0,
    limit,
    offset,
  };
}

export async function getLegistormStaffer(legistormId: number) {
  const [staffer] = await db.select().from(legistormStaffers)
    .where(eq(legistormStaffers.legistormId, legistormId))
    .limit(1);
  return staffer || null;
}

export async function findSchedulerForMember(memberName: string) {
  const schedulerTitles = [
    '%scheduler%',
    '%scheduling%',
    '%director of operations%',
    '%office manager%',
    '%executive assistant%',
    '%personal assistant%',
    '%special assistant%',
    '%director of administration%',
  ];

  const titleConditions = schedulerTitles.map(t => ilike(legistormStaffers.currentTitle, t));

  const memberSearchTerm = `%${memberName.trim()}%`;

  const results = await db.select().from(legistormStaffers)
    .where(
      and(
        ilike(legistormStaffers.currentMemberName, memberSearchTerm),
        eq(legistormStaffers.isCurrentStaff, true),
        or(...titleConditions)
      )
    )
    .orderBy(legistormStaffers.currentTitle)
    .limit(10);

  return results;
}

export async function cleanupStaleSyncs() {
  const staleThreshold = new Date(Date.now() - 10 * 60 * 1000);
  await db.update(legistormSyncLog)
    .set({
      status: "failed",
      errorMessage: "Sync interrupted (server restart)",
      completedAt: new Date(),
    })
    .where(
      and(
        eq(legistormSyncLog.status, "running"),
        sql`${legistormSyncLog.startedAt} < ${staleThreshold}`,
        activeSyncIds.size > 0 ? notInArray(legistormSyncLog.id, Array.from(activeSyncIds)) : undefined,
      )
    );
}

// Who counts as a veteran staffer or military liaison: a military keyword in
// the title or the career research. Shared by /api/veterans/staffers and the
// count on the Staff Directory's Veterans tab so the two always agree.
const MILITARY_KEYWORDS = [
  '%veteran%', '%military%', '%armed forces%', '%army%', '%navy%', '%marine%',
  '%air force%', '%coast guard%', '%national guard%', '%defense%', '%DOD%',
  '%pentagon%', '%VA %', '%veterans affairs%', '%military liaison%',
  '%defense liaison%', '%armed services%', '%space force%'
];

export function veteranStafferWhere() {
  return or(
    ...MILITARY_KEYWORDS.map(kw => ilike(legistormStaffers.currentTitle, kw)),
    ...MILITARY_KEYWORDS.map(kw => ilike(legistormStaffers.careerResearch, kw)),
  );
}

export async function getSyncStatus() {
  await cleanupStaleSyncs();

  const latestSync = await db.select().from(legistormSyncLog)
    .orderBy(desc(legistormSyncLog.startedAt))
    .limit(5);

  const totalStaffers = await db.select({ count: count() }).from(legistormStaffers);
  // One pass over current staff for the directory header.
  const [current] = await db.select({
    total: count(),
    house: sql<number>`count(*) filter (where ${legistormStaffers.chamber} = 'House')`.mapWith(Number),
    senate: sql<number>`count(*) filter (where ${legistormStaffers.chamber} = 'Senate')`.mapWith(Number),
    withEmail: sql<number>`count(*) filter (where coalesce(${legistormStaffers.email}, '') <> '')`.mapWith(Number),
    offices: sql<number>`count(distinct ${legistormStaffers.currentOffice})`.mapWith(Number),
  }).from(legistormStaffers)
    .where(eq(legistormStaffers.isCurrentStaff, true));
  const [veterans] = await db.select({ count: count() }).from(legistormStaffers).where(veteranStafferWhere());

  return {
    syncHistory: latestSync,
    totalStaffers: totalStaffers[0]?.count || 0,
    currentStaffers: current?.total || 0,
    breakdown: {
      house: current?.house || 0,
      senate: current?.senate || 0,
      withEmail: current?.withEmail || 0,
      offices: current?.offices || 0,
      veterans: veterans?.count || 0,
    },
    isConfigured: !!process.env.LEGISTORM_API_KEY,
  };
}

// Marks the given LegiStorm ids as no longer current staff. Returns how many
// rows changed (ids we never stored, or already marked, don't count).
export async function markRetiredStaffers(retiredIds: number[]): Promise<number> {
  let changed = 0;
  const CHUNK = 1000;
  for (let i = 0; i < retiredIds.length; i += CHUNK) {
    const chunk = retiredIds.slice(i, i + CHUNK);
    const rows = await db.update(legistormStaffers)
      .set({ isCurrentStaff: false })
      .where(and(
        inArray(legistormStaffers.legistormId, chunk),
        eq(legistormStaffers.isCurrentStaff, true),
      ))
      .returning({ id: legistormStaffers.id });
    changed += rows.length;
  }
  return changed;
}

// Asks LegiStorm which staffers have left Congress and marks them as not
// current. Returns { retired: ids LegiStorm listed, marked: rows we changed },
// or null if the call failed (already logged).
export async function syncRetiredStaffers(): Promise<{ retired: number; marked: number } | null> {
  try {
    const retiredIds: unknown = await apiCall("/staff/retired-ids");
    if (!Array.isArray(retiredIds)) {
      console.error("[legistorm] retired-ids: unexpected response shape");
      return null;
    }
    const ids = retiredIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const marked = await markRetiredStaffers(ids);
    return { retired: ids.length, marked };
  } catch (error: any) {
    console.error("[legistorm] retired-ids sync failed:", error?.message || error);
    return null;
  }
}
