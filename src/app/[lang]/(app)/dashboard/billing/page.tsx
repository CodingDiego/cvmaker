import { CreditCard, Crown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/components/link";
import { requireUser } from "@/lib/auth/session";
import { PLAN_LIMITS, limitsFor } from "@/lib/billing/entitlements";
import { getEntitlement } from "@/lib/billing/entitlements-server";
import { used } from "@/lib/counters";
import { exportsTodayKey } from "@/lib/cv/export-service";
import { countCvs } from "@/lib/cv/service";
import { getTFromParams } from "@/i18n/server";

export default async function BillingPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ portal?: string }>;
}) {
  const [user, t] = await Promise.all([requireUser("/dashboard/billing"), getTFromParams(params)]);
  const [entitlement, cvs, exportsToday] = await Promise.all([
    getEntitlement(user.id),
    countCvs(user.id),
    used(exportsTodayKey(user.id)),
  ]);
  const isPro = entitlement.plan === "pro";
  const limits = limitsFor(entitlement);
  const planLimits = (plan: "free" | "pro") => ({
    cvs: PLAN_LIMITS[plan].cvs,
    exports: PLAN_LIMITS[plan].exportsPerDay,
  });
  const usage = [
    { label: t("dashboard.billing.usageCvs"), value: cvs, max: limits.cvs },
    { label: t("dashboard.billing.usageExports"), value: exportsToday, max: limits.exportsPerDay },
  ];
  const portalUnavailable = (await searchParams).portal === "unavailable";

  return (
    <section aria-labelledby="billing-title" className="space-y-6">
      <header>
        <h1 id="billing-title" className="text-2xl font-semibold">{t("dashboard.billing.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("dashboard.billing.subtitle")}</p>
      </header>

      {portalUnavailable && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {t("dashboard.billing.portalUnavailable")}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="size-5" />
            {t("dashboard.billing.yourPlan")}
            <Badge variant={isPro ? "default" : "secondary"}>
              {isPro ? t("dashboard.billing.pro") : t("dashboard.billing.free")}
            </Badge>
          </CardTitle>
          <CardDescription>
            {isPro
              ? t("dashboard.billing.proDescription", planLimits("pro"))
              : t("dashboard.billing.freeDescription", planLimits("pro"))}
          </CardDescription>
        </CardHeader>
        {!isPro && (
          <CardContent>
            <Button render={<Link href="/api/checkout" />}>
              <Crown className="size-4" /> {t("dashboard.billing.upgrade")}
            </Button>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.billing.usageTitle")}</CardTitle>
          <CardDescription>
            {!isPro && !entitlement.emailVerified
              ? t("dashboard.billing.usageVerify", planLimits("free"))
              : t("dashboard.billing.usageReset")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {usage.map(({ label, value, max }) => (
            <div key={label} className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-4">
                <span>{label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {value} / {max}
                </span>
              </div>
              <progress
                aria-label={label}
                value={Math.min(value, max)}
                max={max}
                className="block h-2 w-full overflow-hidden rounded-full bg-muted accent-primary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {isPro && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-5" />
              {t("dashboard.billing.portalTitle")}
            </CardTitle>
            <CardDescription>
              {t("dashboard.billing.portalDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button render={<Link href="/api/portal" />}>
              {t("dashboard.billing.openPortal")} <ExternalLink className="size-4" />
            </Button>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
