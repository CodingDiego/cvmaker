"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/i18n/provider";
import type { LimitInfo, LimitReason } from "@/lib/billing/entitlements";

const VERIFY = new Set<LimitReason>(["verify_to_create", "verify_to_export"]);
const UPGRADE = new Set<LimitReason>(["cv_limit", "template_requires_pro"]);

/** Explains a refused action in the user's language, with the way out when there is one. */
export function useLimitMessage() {
  const { t, locale } = useI18n();
  const router = useRouter();

  function message({ reason, limit, resetAt }: LimitInfo): string {
    return t(`limits.${reason}`, {
      limit: limit ?? "",
      time: resetAt
        ? new Date(resetAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
        : "",
    });
  }

  function showLimit(info: LimitInfo): void {
    const action = VERIFY.has(info.reason)
      ? { label: t("limits.verify"), onClick: () => router.push("/verify") }
      : UPGRADE.has(info.reason)
        ? { label: t("templates.upgrade"), onClick: () => window.location.assign("/api/checkout") }
        : undefined;
    toast.error(message(info), { action });
  }

  return { message, showLimit };
}
