import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { cvs, users, type Cv } from "@/db/schema";
import {
  LimitError,
  type LimitReason,
  SAVES_PER_MINUTE,
  UNVERIFIED_CVS_PER_DAY,
  limitsFor,
  requireTemplateAccess,
} from "@/lib/billing/entitlements";
import { getEntitlement } from "@/lib/billing/entitlements-server";
import { endOfUtcDay, refund, take, takeWithin, type TakeResult } from "@/lib/counters";
import { getTemplate } from "@/templates/registry";
import {
  MAX_TEXT_BYTES,
  resumeTextBytes,
  templateStarter,
  type ResumeData,
  type ResumeLanguage,
} from "./types";

/** A CV without its document, for places that only list or count them. */
export type CvSummary = Pick<Cv, "id" | "title" | "templateId" | "updatedAt">;

/** Counter key for one user and one UTC day; the row expires at midnight. */
export function dailyKey(kind: string, subject: string): string {
  return `${kind}:${subject}:${new Date().toISOString().slice(0, 10)}`;
}

export async function listCvSummaries(userId: string): Promise<CvSummary[]> {
  return db
    .select({ id: cvs.id, title: cvs.title, templateId: cvs.templateId, updatedAt: cvs.updatedAt })
    .from(cvs)
    .where(eq(cvs.userId, userId))
    .orderBy(desc(cvs.updatedAt));
}

export async function countCvs(userId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(cvs).where(eq(cvs.userId, userId));
  return row!.n;
}

/** Documents for the dashboard thumbnails, minus photos (most of the bytes). */
export async function listCvs(userId: string): Promise<Omit<Cv, "userId" | "createdAt">[]> {
  return db
    .select({
      id: cvs.id,
      title: cvs.title,
      templateId: cvs.templateId,
      accentColor: cvs.accentColor,
      updatedAt: cvs.updatedAt,
      data: sql<ResumeData>`jsonb_set(${cvs.data}, '{header,photo}', '""')`,
    })
    .from(cvs)
    .where(eq(cvs.userId, userId))
    .orderBy(desc(cvs.updatedAt));
}

export async function getCv(userId: string, cvId: string): Promise<Cv | null> {
  const [row] = await db
    .select()
    .from(cvs)
    .where(and(eq(cvs.id, cvId), eq(cvs.userId, userId)))
    .limit(1);
  return row ?? null;
}

function requireTaken(result: TakeResult, reason: LimitReason, limit: number) {
  if (!result.ok) throw new LimitError({ reason, limit, resetAt: result.resetAt.toISOString() });
}

export async function createCv(
  userId: string,
  input: { templateId?: string; language?: ResumeLanguage } = {},
): Promise<string> {
  const template = getTemplate(input.templateId ?? "");
  const entitlement = await getEntitlement(userId);
  requireTemplateAccess(entitlement.plan, template.id);

  const limits = limitsFor(entitlement);
  const unverified = entitlement.plan === "free" && !entitlement.emailVerified;
  const full = new LimitError({ reason: unverified ? "verify_to_create" : "cv_limit", limit: limits.cvs });
  // Checked before counting: a refused create must not use up a daily allowance.
  if ((await countCvs(userId)) >= limits.cvs) throw full;

  // Keys before the expiry: read the other way round, a create at midnight could
  // pair the new day's key with a window that already ended.
  const taken = [dailyKey("create", userId)];
  const sharedKey = dailyKey("create", "unverified");
  const midnight = endOfUtcDay();
  requireTaken(
    await take(taken[0]!, limits.createsPerDay, midnight),
    unverified ? "verify_to_create" : "create_limit",
    limits.createsPerDay,
  );
  try {
    if (unverified) {
      const slot = await take(sharedKey, UNVERIFIED_CVS_PER_DAY, midnight);
      if (!slot.ok) throw new LimitError({ reason: "verify_to_create" });
      taken.push(sharedKey);
    }

    // One transaction: the row lock queues parallel creates for this user, and the
    // count then sees every CV committed before it, so the limit can't be raced.
    const [, created] = await db.batch([
      db.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update"),
      db.execute<{ id: string }>(sql`
        insert into ${cvs} (user_id, title, template_id, accent_color, data)
        select ${userId}::uuid, 'Untitled CV', ${template.id}, ${template.accentColor},
               ${JSON.stringify(templateStarter(input.language))}::jsonb
        where (select count(*) from ${cvs} where user_id = ${userId}::uuid) < ${limits.cvs}
        returning id
      `),
    ]);
    const id = created.rows[0]?.id;
    if (!id) throw full;
    return id;
  } catch (error) {
    // No CV was created, so nothing is spent.
    await Promise.allSettled(taken.map(refund));
    throw error;
  }
}

export interface CvPatch {
  title?: string;
  templateId?: string;
  accentColor?: string;
  data?: ResumeData;
}

/**
 * Persist an edit (already schema-validated). Returns false when the CV doesn't
 * exist or isn't the user's.
 */
export async function saveCv(userId: string, cvId: string, patch: CvPatch): Promise<boolean> {
  if (patch.data && resumeTextBytes(patch.data) > MAX_TEXT_BYTES) {
    throw new LimitError({ reason: "document_too_large", limit: MAX_TEXT_BYTES / 1024 });
  }
  const entitlement = await getEntitlement(userId);
  const { savesPerDay } = limitsFor(entitlement);
  requireTaken(await takeWithin(`save:${userId}`, SAVES_PER_MINUTE, 60), "too_fast", SAVES_PER_MINUTE);
  requireTaken(await take(dailyKey("save", userId), savesPerDay, endOfUtcDay()), "save_limit", savesPerDay);

  if (patch.templateId !== undefined) {
    const templateId = getTemplate(patch.templateId).id;
    // Only a *change* of template is gated, so a CV made under Pro stays
    // editable after the plan lapses.
    const [current] = await db
      .select({ templateId: cvs.templateId })
      .from(cvs)
      .where(and(eq(cvs.id, cvId), eq(cvs.userId, userId)));
    if (current && current.templateId !== templateId) requireTemplateAccess(entitlement.plan, templateId);
    patch = { ...patch, templateId };
  }

  const updated = await db
    .update(cvs)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(cvs.id, cvId), eq(cvs.userId, userId)))
    .returning({ id: cvs.id });
  return updated.length > 0;
}

export async function deleteCv(userId: string, cvId: string): Promise<void> {
  await db.delete(cvs).where(and(eq(cvs.id, cvId), eq(cvs.userId, userId)));
}
