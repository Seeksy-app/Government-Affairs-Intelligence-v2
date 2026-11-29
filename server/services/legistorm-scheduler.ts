// Keeps the congressional staff directory (legistorm_staffers) current.
//
// Once a week, in the 3 a.m. hour U.S. Eastern on Sunday, it pulls the
// staffers LegiStorm changed since the last completed sync, then marks the
// ones LegiStorm lists as retired. If the directory is more than 8 days
// behind (a missed Sunday, a failed run, a fresh deploy), it catches up on
// the next night instead of waiting for Sunday.
//
// Runs on Render only (production + RENDER set) with LEGISTORM_API_KEY set,
// never from a laptop. At most one attempt per night, and never while
// another sync (manual or scheduled) is running.
//
// A failed or rejected call changes nothing: syncStaffers only writes rows
// LegiStorm returned, and the retired pass runs only after a good sync. So
// while the subscription is lapsed (it expired in 2026; the saved directory
// is kept until it's renewed) this costs one rejected request a week.
//
// Cost: a full pull of every staffer took 34 API pages (~1 minute) in March
// 2026, so a weekly change-only pull is a few pages plus one retired-ids call.
// The service already waits 300 ms between pages.
//
// Find it in the Render logs by searching "[legistorm]".

import { db } from "../db";
import { legistormSyncLog } from "@shared/schema";
import { desc, eq, gte } from "drizzle-orm";
import { claimSyncSlot, runIncrementalSync, syncRetiredStaffers } from "./legistorm-service";

const TAG = "[legistorm]";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const RUN_HOUR_ET = 3; // 3:00–3:59 a.m. Eastern
const WEEKLY_DAY_ET = "Sun";
const CATCH_UP_AFTER = 8 * DAY;
const MIN_GAP_BETWEEN_ATTEMPTS = 20 * HOUR;

// Changing LEGISTORM_API_KEY on Render restarts the server, so a key
// rejection from before this boot may already be fixed.
const BOOTED_AT = new Date();

let started = false;
let checking = false;

function easternNow(now: Date): { hour: number; weekday: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? -1);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  return { hour, weekday };
}

function isAuthError(message: string | null | undefined): boolean {
  return !!message && /LegiStorm API error (401|403)\b/.test(message);
}

// Decides whether tonight is a sync night. Returns a reason to run, or null.
async function dueReason(now: Date): Promise<string | null> {
  const { hour, weekday } = easternNow(now);
  if (hour !== RUN_HOUR_ET) return null;

  // One attempt per night, and give a manual run from the admin menu room.
  const recent = await db.select({ id: legistormSyncLog.id }).from(legistormSyncLog)
    .where(gte(legistormSyncLog.startedAt, new Date(now.getTime() - MIN_GAP_BETWEEN_ATTEMPTS)))
    .limit(1);
  if (recent.length > 0) return null;

  if (weekday === WEEKLY_DAY_ET) return "weekly";

  const [lastCompleted] = await db.select({ completedAt: legistormSyncLog.completedAt })
    .from(legistormSyncLog)
    .where(eq(legistormSyncLog.status, "completed"))
    .orderBy(desc(legistormSyncLog.completedAt))
    .limit(1);
  const lastAt = lastCompleted?.completedAt?.getTime() ?? 0;
  if (now.getTime() - lastAt < CATCH_UP_AFTER) return null;

  // If this server's key was rejected last time (e.g. the LegiStorm
  // subscription lapsed), retrying every night won't help; wait for the
  // weekly slot (one request a week). A rejection from before this boot
  // doesn't count: the key may have been replaced since.
  const [lastRun] = await db.select({
    status: legistormSyncLog.status,
    errorMessage: legistormSyncLog.errorMessage,
    startedAt: legistormSyncLog.startedAt,
  })
    .from(legistormSyncLog)
    .orderBy(desc(legistormSyncLog.startedAt))
    .limit(1);
  if (
    lastRun?.status === "failed" &&
    isAuthError(lastRun.errorMessage) &&
    lastRun.startedAt && lastRun.startedAt >= BOOTED_AT
  ) return null;

  return lastAt ? `catch-up (last completed ${new Date(lastAt).toISOString().slice(0, 10)})` : "catch-up (never completed)";
}

async function runScheduledSync(reason: string): Promise<void> {
  // Held for the whole run, retired pass included, so a manual sync from
  // the admin menu can't start in between.
  const release = await claimSyncSlot();
  if (!release) {
    console.log(`${TAG} scheduled sync skipped: another sync is running`);
    return;
  }
  try {
    await runClaimed(reason);
  } finally {
    release();
  }
}

async function runClaimed(reason: string): Promise<void> {

  const startedAt = Date.now();
  console.log(`${TAG} scheduled incremental sync starting (${reason})`);
  const { logId, done } = await runIncrementalSync();
  const result = await done;
  const secs = Math.round((Date.now() - startedAt) / 1000);

  if (!result.ok) {
    const hint = isAuthError(result.error)
      ? " — LegiStorm rejected the API key (subscription expired?). Saved staffer data is untouched. After renewing, update LEGISTORM_API_KEY on Render; the next 3 a.m. ET check will catch up"
      : "";
    console.error(`${TAG} incremental sync failed after ${secs}s (log ${logId}): ${result.error}${hint}`);
    return;
  }
  console.log(`${TAG} incremental sync complete in ${secs}s: ${result.processed} staffers updated since ${result.updatedFrom}`);

  const retired = await syncRetiredStaffers();
  if (retired) {
    console.log(`${TAG} retired pass complete: LegiStorm lists ${retired.retired} retired ids, ${retired.marked} newly marked not current`);
  }
}

async function check(): Promise<void> {
  if (checking) return;
  checking = true;
  try {
    const reason = await dueReason(new Date());
    if (reason) await runScheduledSync(reason);
  } catch (err: any) {
    console.error(`${TAG} scheduler error:`, err?.message || err);
  } finally {
    checking = false;
  }
}

export function startLegistormScheduler(): void {
  if (started) return;
  if (process.env.NODE_ENV !== "production" || !process.env.RENDER) {
    console.log(`${TAG} scheduled sync off (runs on Render only)`);
    return;
  }
  if (!process.env.LEGISTORM_API_KEY) {
    console.log(`${TAG} scheduled sync off: LEGISTORM_API_KEY not set`);
    return;
  }
  started = true;
  // Hourly checks land exactly once in each clock hour, so the 3 a.m. ET
  // window is always seen. The early check covers a deploy late in the
  // window (after the boot-time resume has cleared interrupted syncs).
  setInterval(check, HOUR);
  setTimeout(check, 30 * 1000);
  console.log(`${TAG} scheduled sync on: weekly (Sunday ${RUN_HOUR_ET} a.m. ET), nightly catch-up when more than 8 days behind`);
}
