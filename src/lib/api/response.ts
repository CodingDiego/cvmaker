import "server-only";
import type { LimitError, LimitInfo } from "@/lib/billing/entitlements";

/**
 * JSON responses for the route handlers. Routes resolve the user with
 * `getCurrentUser()` (already React-`cache()`-deduped) and return 401 instead of
 * redirecting — redirects are for page navigations, not data fetches.
 */
export function unauthorized() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}

export function notFoundJson() {
  return Response.json({ error: "Not found" }, { status: 404 });
}

const RETRYABLE = new Set<LimitInfo["reason"]>(["export_limit", "save_limit", "too_fast", "verify_to_export"]);

/** Refusals travel as `{ limit: LimitInfo }` so the client can explain them. */
export function limitJson({ info }: LimitError) {
  return Response.json({ limit: info }, { status: RETRYABLE.has(info.reason) ? 429 : 403 });
}
