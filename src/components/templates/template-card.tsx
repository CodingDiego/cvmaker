"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ArrowRight, Crown, FilePlus2, Loader2, MailCheck, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createCvAction } from "@/lib/cv/actions";
import { useLimitMessage } from "@/components/use-limit-message";
import { limitsFor, type Entitlement } from "@/lib/billing/entitlements";
import type { DesignMeta } from "@/templates/designs/types";
import { useI18n } from "@/i18n/provider";

export interface TemplateDraft {
  id: string;
  title: string;
  updatedAt: string;
}

export function UseTemplateButton({
  templateId,
  draft,
  access = "free",
  entitlement,
  draftCount,
  isAuthed = true,
}: {
  templateId: string;
  draft?: TemplateDraft | null;
  access?: DesignMeta["access"];
  entitlement: Entitlement;
  draftCount: number;
  isAuthed?: boolean;
}) {
  const { t, locale } = useI18n();
  const { showLimit } = useLimitMessage();
  const router = useRouter();
  const [pending, start] = useTransition();

  const { plan, emailVerified } = entitlement;
  const requiresUpgrade = access === "pro" && plan !== "pro";
  const reachedDraftLimit = draftCount >= limitsFor(entitlement).cvs;
  // An unverified account grows by confirming its email, not by paying.
  const mustVerify = reachedDraftLimit && plan !== "pro" && !emailVerified;
  const canStartNew = !requiresUpgrade && !reachedDraftLimit;

  function startNew() {
    start(async () => {
      const { limit } = await createCvAction(templateId, locale);
      showLimit(limit);
    });
  }

  // Logged-out: carry the intent through sign-up. After auth, `/start/<id>`
  // creates the CV and drops the user straight into the editor.
  if (!isAuthed) {
    return (
      <Button
        size="sm"
        className="w-full"
        render={<Link href={`/register?next=${encodeURIComponent(`/start/${templateId}`)}`} />}
      >
        <ArrowRight className="size-4" /> {t("templates.useTemplate")}
      </Button>
    );
  }

  if (requiresUpgrade) {
    return (
      <Button size="sm" className="w-full" render={<Link href="/api/checkout" />}>
        <Crown className="size-4" /> {t("templates.upgradeToUse")}
      </Button>
    );
  }

  const raiseLimit = mustVerify ? (
    <Button size="sm" variant="outline" className="w-full flex-1" render={<Link href="/verify" />}>
      <MailCheck className="size-4" /> {t("limits.verify")}
    </Button>
  ) : (
    <Button size="sm" variant="outline" className="w-full flex-1" render={<Link href="/api/checkout" />}>
      <Crown className="size-4" /> {t("templates.upgradeMoreDrafts")}
    </Button>
  );

  if (!draft && reachedDraftLimit) return raiseLimit;

  if (!draft) {
    return (
      <Button size="sm" className="w-full" disabled={pending} onClick={startNew}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
        {t("templates.useTemplate")}
      </Button>
    );
  }

  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" variant="outline" className="w-full" />}>
        <PencilLine className="size-4" /> {t("templates.continueOrNew")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("templates.draftDialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("templates.draftDialogDescription", {
              title: draft.title,
              date: new Date(draft.updatedAt).toLocaleDateString(),
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => router.push(`/editor/${draft.id}`)}>
            <PencilLine className="size-4" /> {t("templates.continueDraft")}
          </Button>
          {canStartNew ? (
            <Button variant="outline" className="flex-1" disabled={pending} onClick={startNew}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FilePlus2 className="size-4" />
              )}
              {t("templates.startNew")}
            </Button>
          ) : (
            raiseLimit
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
