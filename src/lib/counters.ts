import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { counters } from "@/db/schema";

/**
 * Shared, short-lived state in Postgres: quotas, rate limits and one-time
 * values. Every mutation is a single atomic statement, so parallel requests on
 * different function instances can't slip past a limit.
 */

export interface TakeResult {
  ok: boolean;
  /** When the current window ends (and a blocked caller may try again). */
  resetAt: Date;
}

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000);

/** End of the current UTC day: when every daily quota resets. */
export function endOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** Use one unit of `key`, up to `limit` before `expiresAt`. Blocked calls write nothing. */
export async function take(key: string, limit: number, expiresAt: Date): Promise<TakeResult> {
  const expired = sql`${counters.expiresAt} <= now()`;
  const [row] = await db
    .insert(counters)
    .values({ key, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: counters.key,
      set: {
        count: sql`case when ${expired} then 1 else ${counters.count} + 1 end`,
        expiresAt: sql`case when ${expired} then excluded.expires_at else ${counters.expiresAt} end`,
      },
      setWhere: sql`${expired} or ${counters.count} < ${limit}`,
    })
    .returning({ expiresAt: counters.expiresAt });
  if (row) return { ok: true, resetAt: row.expiresAt };

  const [current] = await db
    .select({ expiresAt: counters.expiresAt })
    .from(counters)
    .where(eq(counters.key, key));
  return { ok: false, resetAt: current?.expiresAt ?? expiresAt };
}

/** Like {@link take}, with a window that starts at the first use. */
export function takeWithin(key: string, limit: number, seconds: number): Promise<TakeResult> {
  return take(key, limit, inSeconds(seconds));
}

/** Give one unit back, e.g. when the work it paid for failed. */
export async function refund(key: string): Promise<void> {
  await db
    .update(counters)
    .set({ count: sql`greatest(${counters.count} - 1, 0)` })
    .where(eq(counters.key, key));
}

/** Units used so far in the current window. */
export async function used(key: string): Promise<number> {
  const [row] = await db
    .select({ count: counters.count })
    .from(counters)
    .where(and(eq(counters.key, key), gt(counters.expiresAt, sql`now()`)));
  return row?.count ?? 0;
}

/** Store a value for `seconds`, replacing any previous one. */
export async function putValue(key: string, value: string, seconds: number): Promise<void> {
  const row = { value, count: 0, expiresAt: inSeconds(seconds) };
  await db.insert(counters).values({ key, ...row }).onConflictDoUpdate({ target: counters.key, set: row });
}

export async function readValue(key: string): Promise<string | null> {
  const [row] = await db
    .select({ value: counters.value })
    .from(counters)
    .where(and(eq(counters.key, key), gt(counters.expiresAt, sql`now()`)));
  return row?.value ?? null;
}

/** Read and delete in one statement, so a value can be used exactly once. */
export async function consumeValue(key: string): Promise<string | null> {
  const [row] = await db
    .delete(counters)
    .where(and(eq(counters.key, key), gt(counters.expiresAt, sql`now()`)))
    .returning({ value: counters.value });
  return row?.value ?? null;
}

export async function purgeExpiredCounters(): Promise<void> {
  await db.delete(counters).where(lt(counters.expiresAt, sql`now()`));
}
