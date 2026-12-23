import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { tags } from "@/lib/cache-tags";
import { readResume } from "./types";
import { listCvs, getCv } from "./service";
import type { CvDetail, CvListItem } from "./cv-queries";

/**
 * Cached read layer for the CV domain. These are the ONLY cached CV reads — the
 * low-level `service.ts` reads stay uncached because mutations call them right
 * after a write and must see fresh rows. Each function is keyed by its
 * serializable args (userId / cvId) and tagged so a mutation expires exactly the
 * right entry.
 */

export async function getCvListCached(userId: string): Promise<CvListItem[]> {
  "use cache";
  cacheTag(tags.cvList(userId));
  cacheLife("hours");
  const rows = await listCvs(userId);
  return rows.map((cv) => ({ ...cv, updatedAt: cv.updatedAt.toISOString(), data: readResume(cv.data) }));
}

export async function getCvDetailCached(userId: string, cvId: string): Promise<CvDetail | null> {
  "use cache";
  cacheTag(tags.cv(cvId));
  cacheLife("hours");
  const cv = await getCv(userId, cvId);
  if (!cv) return null;
  return {
    cvId: cv.id,
    title: cv.title,
    templateId: cv.templateId,
    accentColor: cv.accentColor,
    data: readResume(cv.data),
  };
}
