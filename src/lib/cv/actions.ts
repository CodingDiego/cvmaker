"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { LimitError, type LimitInfo } from "@/lib/billing/entitlements";
import { tags } from "@/lib/cache-tags";
import { createCv, deleteCv, saveCv } from "./service";
import { MAX_CHARS, RESUME_LANGUAGES, cleanText, type ResumeLanguage } from "./types";

// Autosave lives at PUT /api/cvs/:cvId; these are the one-off mutations.

const createInput = z.object({
  templateId: z.string().max(64),
  language: z.enum(RESUME_LANGUAGES).optional(),
});

export async function createCvAction(
  templateId: string,
  language?: ResumeLanguage,
): Promise<{ limit: LimitInfo }> {
  const user = await requireUser();
  const input = createInput.parse({ templateId, language });
  let cvId: string;
  try {
    cvId = await createCv(user.id, input);
  } catch (error) {
    if (error instanceof LimitError) return { limit: error.info };
    throw error;
  }

  // RYOW: expire the list cache before navigating so the dashboard (if revisited)
  // and any client refetch see the new CV immediately.
  updateTag(tags.cvList(user.id));
  redirect(`/editor/${cvId}`);
}

export async function deleteCvAction(cvId: string): Promise<void> {
  const user = await requireUser();
  await deleteCv(user.id, z.uuid().parse(cvId));
  updateTag(tags.cvList(user.id));
  updateTag(tags.cv(cvId));
}

export async function renameCvAction(cvId: string, title: string): Promise<void> {
  const user = await requireUser();
  const name = cleanText(MAX_CHARS.short).parse(title).trim() || "Untitled CV";
  await saveCv(user.id, z.uuid().parse(cvId), { title: name });
  updateTag(tags.cv(cvId));
  updateTag(tags.cvList(user.id));
}
