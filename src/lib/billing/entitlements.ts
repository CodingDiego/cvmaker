import { getTemplateAccess } from "@/templates/registry";

export type BillingPlan = "free" | "pro";

/**
 * What each plan includes. The numbers sit well above real use (tailoring a CV
 * for 15 applications in a day is about 30 downloads) and far below what makes
 * a free account worth scripting as a render API.
 */
export const PLAN_LIMITS = {
  free: { cvs: 5, createsPerDay: 20, exportsPerDay: 30, savesPerDay: 3000 },
  pro: { cvs: 100, createsPerDay: 100, exportsPerDay: 200, savesPerDay: 6000 },
} as const;

/** Until the email is confirmed: enough to finish and download one CV. */
const UNVERIFIED_LIMITS = { ...PLAN_LIMITS.free, cvs: 1, createsPerDay: 3, exportsPerDay: 3 };

/** Same for every plan: these stop loops, not people. */
export const EXPORTS_PER_MINUTE = 10;
export const EXPORT_REFUNDS_PER_DAY = 3;
export const SAVES_PER_MINUTE = 60;
/** Across all unverified accounts together, so mass signups can't fill the database. */
export const UNVERIFIED_CVS_PER_DAY = 100;

export interface PlanLimits {
  cvs: number;
  createsPerDay: number;
  exportsPerDay: number;
  savesPerDay: number;
}

export interface Entitlement {
  plan: BillingPlan;
  emailVerified: boolean;
}

/** A paying customer gets what they paid for, even if our email bounced. */
export function limitsFor({ plan, emailVerified }: Entitlement): PlanLimits {
  if (plan === "pro") return PLAN_LIMITS.pro;
  return emailVerified ? PLAN_LIMITS.free : UNVERIFIED_LIMITS;
}

export type LimitReason =
  | "cv_limit"
  | "create_limit"
  | "export_limit"
  | "save_limit"
  | "too_fast"
  | "verify_to_create"
  | "verify_to_export"
  | "template_requires_pro"
  | "document_too_large"
  | "invalid_document";

/** What the client needs to explain a refusal (copy lives in `limits.*`). */
export interface LimitInfo {
  reason: LimitReason;
  limit?: number;
  /** ISO time when the user can try again. */
  resetAt?: string;
}

export class LimitError extends Error {
  constructor(readonly info: LimitInfo) {
    super(info.reason);
    this.name = "LimitError";
  }
}

export function canUseTemplate(plan: BillingPlan, templateId: string) {
  return plan === "pro" || getTemplateAccess(templateId) === "free";
}

export function requireTemplateAccess(plan: BillingPlan, templateId: string) {
  if (!canUseTemplate(plan, templateId)) throw new LimitError({ reason: "template_requires_pro" });
}
