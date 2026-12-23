import "server-only";
import { endOfUtcDay, refund, take, takeWithin } from "@/lib/counters";
import { hmac } from "./crypto";

/**
 * Auth rate limits. The per-IP numbers leave room for a classroom or library
 * behind one address; the per-account ones are what stop guessing.
 */

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** Emails are hashed: counter rows shouldn't hold addresses. */
const account = (email: string) => hmac(email.trim().toLowerCase()).slice(0, 32);

const day = () => new Date().toISOString().slice(0, 10);

/** In order, stopping at the first refusal, so a refused try doesn't use up the rest. */
async function all(...checks: (() => Promise<{ ok: boolean }>)[]): Promise<boolean> {
  for (const check of checks) if (!(await check()).ok) return false;
  return true;
}

export const allowRegister = (ip: string) =>
  all(
    () => takeWithin(`register:${ip}`, 20, HOUR),
    () => take(`register:${ip}:${day()}`, 60, endOfUtcDay()),
  );

/**
 * Count a sign-in attempt. Call `succeeded()` once the password checks out, so
 * only failures use up the account's allowance.
 */
export async function allowLogin(ip: string, email: string) {
  const id = account(email);
  const pair = `login:${id}:${ip}`;
  const total = `login:${id}`;
  const ok = await all(
    () => takeWithin(`login-ip:${ip}`, 60, 5 * MINUTE),
    () => takeWithin(pair, 8, 15 * MINUTE),
    () => takeWithin(total, 30, HOUR),
  );
  return { ok, succeeded: () => Promise.all([refund(pair), refund(total)]) };
}

export const allowTwoFactorAttempt = (ip: string, challengeId: string, userId: string) =>
  all(
    () => takeWithin(`2fa-ip:${ip}`, 60, 10 * MINUTE),
    () => takeWithin(`2fa-challenge:${hmac(challengeId).slice(0, 32)}`, 5, 10 * MINUTE),
    () => takeWithin(`2fa-user:${userId}`, 10, HOUR),
  );

/** Requests and completed resets share the per-IP allowance. */
export const allowResetFromIp = (ip: string) => all(() => takeWithin(`reset-ip:${ip}`, 20, HOUR));

export const allowResetEmail = (email: string) =>
  all(
    () => takeWithin(`reset:${account(email)}`, 3, HOUR),
    () => take(`reset:${account(email)}:${day()}`, 6, endOfUtcDay()),
  );

export const allowVerificationEmail = (ip: string, userId: string) =>
  all(
    () => takeWithin(`verify-ip:${ip}`, 20, HOUR),
    () => takeWithin(`verify:${userId}`, 1, MINUTE),
    () => take(`verify:${userId}:${day()}`, 5, endOfUtcDay()),
  );
