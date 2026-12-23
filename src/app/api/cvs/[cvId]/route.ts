import { revalidateTag } from "next/cache";
import { z } from "zod";
import { limitJson, notFoundJson, unauthorized } from "@/lib/api/response";
import { getCurrentUser } from "@/lib/auth/session";
import { LimitError } from "@/lib/billing/entitlements";
import { tags } from "@/lib/cache-tags";
import { getCvDetailCached } from "@/lib/cv/cv-reads";
import { saveCv } from "@/lib/cv/service";
import { MAX_CHARS, cleanText, resumeSchema } from "@/lib/cv/types";

type Context = { params: Promise<{ cvId: string }> };

const cvIdSchema = z.uuid();

const saveSchema = z.object({
  title: cleanText(MAX_CHARS.short).transform((v) => v.trim() || "Untitled CV"),
  templateId: z.string().max(64),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  data: resumeSchema,
});

// GET /api/cvs/:cvId — a single CV document (seeds the editor store on the client).
export async function GET(_req: Request, { params }: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const cvId = cvIdSchema.safeParse((await params).cvId);
  const cv = cvId.success ? await getCvDetailCached(user.id, cvId.data) : null;
  if (!cv) return notFoundJson();
  return Response.json(cv);
}

/**
 * PUT /api/cvs/:cvId — autosave. A route handler rather than a Server Action
 * because an action that expires cache tags re-renders the editor, reading the
 * whole CV back from the database after every pause in typing.
 */
export async function PUT(request: Request, { params }: Context) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const cvId = cvIdSchema.safeParse((await params).cvId);
  if (!cvId.success) return notFoundJson();

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    // `data.experience.2.role` → tell the user which section to look at.
    const [root, section] = parsed.error.issues[0]?.path ?? [];
    return Response.json(
      { limit: { reason: "invalid_document" }, section: root === "data" ? section : root },
      { status: 400 },
    );
  }

  try {
    if (!(await saveCv(user.id, cvId.data, parsed.data))) return notFoundJson();
  } catch (error) {
    if (error instanceof LimitError) return limitJson(error);
    throw error;
  }
  revalidateTag(tags.cv(cvId.data), { expire: 0 });
  revalidateTag(tags.cvList(user.id), { expire: 0 });
  return Response.json({ ok: true });
}
