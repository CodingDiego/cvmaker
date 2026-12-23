import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LimitError } from "@/lib/billing/entitlements";
import { tags } from "@/lib/cache-tags";
import { createCv } from "@/lib/cv/service";
import { getLocale } from "@/i18n/server";

/**
 * `/start/<templateId>` — resolve a "use this template" intent.
 *
 * This GET creates a CV, so never point a `<Link>` at it: a prefetch would create
 * one too. It is only reached through `?next=` after sign-in.
 *
 * Logged-out visitors are sent through auth with `?next=` pointing back here, so
 * after they sign up / sign in they land exactly where they intended: a fresh
 * editor for the chosen template. Plan/limit gating mirrors `UseTemplateButton`
 * so the server stays the source of truth.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ templateId: string }> },
) {
  const { templateId } = await params;
  // Relative redirects: the locale and the session cookies live on the host the
  // visitor is on, which `req.url` doesn't reliably report outside Vercel.
  const here = `/start/${encodeURIComponent(templateId)}`;

  const user = await getCurrentUser();
  if (!user) redirect(`/register?next=${encodeURIComponent(here)}`);

  let cvId: string;
  try {
    cvId = await createCv(user.id, { templateId, language: await getLocale() });
  } catch (error) {
    if (!(error instanceof LimitError)) throw error;
    // Send people to whatever raises the limit they hit.
    const next = {
      verify_to_create: "/verify",
      template_requires_pro: "/api/checkout",
      cv_limit: "/dashboard/billing",
    }[error.info.reason as string];
    redirect(next ?? "/dashboard");
  }
  revalidateTag(tags.cvList(user.id), { expire: 0 });
  redirect(`/editor/${cvId}`);
}
