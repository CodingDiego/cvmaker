import "server-only";
import JSZip from "jszip";
import {
  EXPORTS_PER_MINUTE,
  EXPORT_REFUNDS_PER_DAY,
  LimitError,
  limitsFor,
  requireTemplateAccess,
} from "@/lib/billing/entitlements";
import { getEntitlement } from "@/lib/billing/entitlements-server";
import { endOfUtcDay, refund, take, takeWithin } from "@/lib/counters";
import { renderDocx } from "@/templates/render/docx";
import { renderPdf } from "@/templates/render/pdf";
import { dailyKey, getCv } from "./service";
import { readResume } from "./types";

export const EXPORT_CONTENT_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  zip: "application/zip",
} as const;

export type ExportFormat = keyof typeof EXPORT_CONTENT_TYPES;

export function isExportFormat(value: string): value is ExportFormat {
  return Object.hasOwn(EXPORT_CONTENT_TYPES, value);
}

/** Counter key holding a user's downloads for the current UTC day. */
export const exportsTodayKey = (userId: string) => dailyKey("export", userId);

/** File name the recruiter sees: the CV's title, or the person's name if untitled. */
function baseName(title: string, fullName: string): string {
  const named = title === "Untitled CV" && fullName.trim() ? `${fullName.trim()} CV` : title;
  return named.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "CV";
}

async function render(cv: NonNullable<Awaited<ReturnType<typeof getCv>>>, format: ExportFormat) {
  const data = readResume(cv.data);
  const name = baseName(cv.title, data.header.fullName);
  const opts = { templateId: cv.templateId, accentColor: cv.accentColor };
  if (format === "pdf") return { name, buffer: await renderPdf(data, opts) };
  if (format === "docx") return { name, buffer: await renderDocx(data, opts) };

  const zip = new JSZip();
  zip.file(`${name}.pdf`, await renderPdf(data, opts));
  zip.file(`${name}.docx`, await renderDocx(data, opts));
  return { name, buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

/**
 * Render a CV on demand; nothing is stored. Counts one download per request
 * (a ZIP is one). Returns null when the CV doesn't exist or isn't the user's.
 */
export async function exportCv(
  userId: string,
  cvId: string,
  format: ExportFormat,
): Promise<{ buffer: Buffer; filename: string } | null> {
  const [cv, entitlement] = await Promise.all([getCv(userId, cvId), getEntitlement(userId)]);
  if (!cv) return null;
  requireTemplateAccess(entitlement.plan, cv.templateId);

  const burst = await takeWithin(`export:${userId}`, EXPORTS_PER_MINUTE, 60);
  if (!burst.ok) {
    throw new LimitError({ reason: "too_fast", limit: EXPORTS_PER_MINUTE, resetAt: burst.resetAt.toISOString() });
  }
  const limit = limitsFor(entitlement).exportsPerDay;
  const key = exportsTodayKey(userId);
  const day = await take(key, limit, endOfUtcDay());
  if (!day.ok) {
    const unverified = entitlement.plan === "free" && !entitlement.emailVerified;
    throw new LimitError({
      reason: unverified ? "verify_to_export" : "export_limit",
      limit,
      resetAt: day.resetAt.toISOString(),
    });
  }

  try {
    const { name, buffer } = await render(cv, format);
    return { buffer, filename: `${name}.${format}` };
  } catch (error) {
    // Our failure shouldn't cost a download, but a CV that always fails to
    // render must not be a free loop either.
    const allowed = await take(dailyKey("export-refund", userId), EXPORT_REFUNDS_PER_DAY, endOfUtcDay());
    if (allowed.ok) await refund(key);
    throw error;
  }
}
