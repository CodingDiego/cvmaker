import { z } from "zod";
import { limitJson, notFoundJson, unauthorized } from "@/lib/api/response";
import { getCurrentUser } from "@/lib/auth/session";
import { LimitError } from "@/lib/billing/entitlements";
import { EXPORT_CONTENT_TYPES, exportCv, isExportFormat } from "@/lib/cv/export-service";

// A capped document renders in well under two seconds; anything longer is stuck.
export const maxDuration = 30;

/** RFC 6266: an ASCII fallback plus the real (UTF-8) name. */
function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

// GET /api/cvs/:cvId/export?format=pdf|docx|zip — render and stream, store nothing.
export async function GET(request: Request, { params }: { params: Promise<{ cvId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const format = new URL(request.url).searchParams.get("format") ?? "pdf";
  if (!isExportFormat(format)) {
    return Response.json({ error: "Unsupported export format" }, { status: 400 });
  }
  const cvId = z.uuid().safeParse((await params).cvId);
  if (!cvId.success) return notFoundJson();

  try {
    const file = await exportCv(user.id, cvId.data, format);
    if (!file) return notFoundJson();
    return new Response(new Uint8Array(file.buffer), {
      headers: {
        "Content-Type": EXPORT_CONTENT_TYPES[format],
        "Content-Disposition": contentDisposition(file.filename),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof LimitError) return limitJson(error);
    throw error;
  }
}
