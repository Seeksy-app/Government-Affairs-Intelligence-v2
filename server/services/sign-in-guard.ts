// Slows down password guessing. Counts failures per email address and per
// network address in memory (the app runs as one Render instance; a restart
// clears the counts, which is fine — it only resets the waiting time).
//
// Limits: 8 wrong passwords for one email within 15 minutes pauses sign-in
// for that email for 15 minutes from the 8th; 30 from one network address
// does the same for that address (an office behind one address can still
// sign in). Password-reset emails: 5 per address and 20 per network address,
// each followed by an hour's pause.

type Bucket = { count: number; resetAt: number };

class Counter {
  private buckets = new Map<string, Bucket>();
  constructor(private limit: number, private windowMs: number) {}

  /** Milliseconds until this key may try again, or 0 if it isn't blocked. */
  blockedFor(key: string, now = Date.now()): number {
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) return 0;
    return b.count >= this.limit ? b.resetAt - now : 0;
  }

  hit(key: string, now = Date.now()) {
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    b.count += 1;
    // Reaching the limit starts a full pause from this moment, not whatever
    // is left of the window that began with the first failure.
    if (b.count === this.limit) b.resetAt = now + this.windowMs;
  }

  clear(key: string) {
    this.buckets.delete(key);
  }

  /** Takes back one hit (never below zero). */
  refund(key: string, now = Date.now()) {
    const b = this.buckets.get(key);
    if (b && b.resetAt > now && b.count > 0) b.count -= 1;
  }

  sweep(now = Date.now()) {
    this.buckets.forEach((b, k) => {
      if (b.resetAt <= now) this.buckets.delete(k);
    });
  }
}

const MIN = 60 * 1000;
const loginByEmail = new Counter(8, 15 * MIN);
const loginByIp = new Counter(30, 15 * MIN);
const resetByEmail = new Counter(5, 60 * MIN);
const resetByIp = new Counter(20, 60 * MIN);

setInterval(() => {
  for (const c of [loginByEmail, loginByIp, resetByEmail, resetByIp]) c.sweep();
}, 10 * MIN).unref();

/** The caller's address. `trust proxy` is set to 1, so req.ip is Render's view of the client. */
export function clientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

const norm = (email: string) => email.trim().toLowerCase();

function minutes(ms: number) {
  return Math.max(1, Math.ceil(ms / MIN));
}

export interface Blocked {
  retryAfterSec: number;
  message: string;
}

/**
 * Checks and counts one sign-in attempt in a single synchronous step, before
 * any database or bcrypt work, so a burst of parallel requests can't all slip
 * past the check. Every attempt counts against the email and the network
 * address until the password proves correct; then recordLoginSuccess refunds
 * it (the email's count is cleared, the address gets this attempt back). The
 * address count therefore ends up counting wrong passwords and unknown emails.
 */
export function beginLogin(email: string, ip: string): Blocked | null {
  const key = norm(email);
  const ms = Math.max(loginByEmail.blockedFor(key), loginByIp.blockedFor(ip));
  if (ms) {
    const m = minutes(ms);
    return {
      retryAfterSec: Math.ceil(ms / 1000),
      message: `Too many sign-in attempts. Wait ${m} minute${m === 1 ? "" : "s"} and try again, or use "Forgot password" to reset it.`,
    };
  }
  loginByEmail.hit(key);
  loginByIp.hit(ip);
  return null;
}

/** A correct password clears that email's count and gives the address this attempt back. */
export function recordLoginSuccess(email: string, ip: string) {
  loginByEmail.clear(norm(email));
  loginByIp.refund(ip);
}

/** Checks and counts one reset request. */
export function resetBlocked(email: string, ip: string): Blocked | null {
  const ms = Math.max(resetByEmail.blockedFor(norm(email)), resetByIp.blockedFor(ip));
  if (ms) {
    const m = minutes(ms);
    return {
      retryAfterSec: Math.ceil(ms / 1000),
      message: `Too many reset requests. Check your inbox (and spam folder) for the last link, or try again in ${m} minute${m === 1 ? "" : "s"}.`,
    };
  }
  resetByEmail.hit(norm(email));
  resetByIp.hit(ip);
  return null;
}
