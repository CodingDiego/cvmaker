import { describe, expect, test } from "bun:test";
import { PLAN_LIMITS, canUseTemplate, limitsFor } from "@/lib/billing/entitlements";
import { FREE_TEMPLATES, PRO_TEMPLATES, TEMPLATES } from "@/templates/registry";

describe("billing entitlements", () => {
  test("gates premium templates to the pro plan", () => {
    // Premium designs live in the private `/.premium` overlay and are absent in
    // the open-source build/test env, so we assert the gating *contract* rather
    // than a catalog size.
    expect(PRO_TEMPLATES.every((t) => !canUseTemplate("free", t.id))).toBe(true);
    expect(TEMPLATES.every((t) => canUseTemplate("pro", t.id))).toBe(true);
    expect(FREE_TEMPLATES.length).toBeGreaterThan(0);
    expect(FREE_TEMPLATES.every((t) => canUseTemplate("free", t.id))).toBe(true);
  });

  test("an unverified email gets a smaller allowance, unless the account pays", () => {
    expect(limitsFor({ plan: "free", emailVerified: true })).toEqual(PLAN_LIMITS.free);
    expect(limitsFor({ plan: "free", emailVerified: false })).toMatchObject({ cvs: 1, exportsPerDay: 3 });
    expect(limitsFor({ plan: "pro", emailVerified: false })).toEqual(PLAN_LIMITS.pro);
  });

  test("template ids are unique", () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
