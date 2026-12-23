"use client";

import { Link } from "@/components/link";
import { ArrowLeft, Check, CloudOff, Crown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCvStore } from "@/lib/cv/store";
import { TEMPLATES, getTemplate } from "@/templates/registry";
import { canUseTemplate, type BillingPlan } from "@/lib/billing/entitlements";
import { ExportMenu } from "./export-menu";
import { useLimitMessage } from "@/components/use-limit-message";
import type { SaveState } from "@/lib/cv/autosaver";
import { MAX_CHARS, RESUME_LANGUAGES, type ResumeLanguage } from "@/lib/cv/types";
import { localeLabels } from "@/i18n/config";
import { useT } from "@/i18n/provider";

const SECTION_NAMES: Record<string, string> = { header: "personal" };

function SaveIndicator({ save }: { save: SaveState }) {
  const t = useT();
  const { message } = useLimitMessage();
  if (save.status === "saving")
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" /> {t("editor.saving")}
      </span>
    );
  if (save.status === "saved")
    return (
      <span className="flex items-center gap-1.5 text-xs text-primary">
        <Check className="size-3.5" /> {t("editor.saved")}
      </span>
    );
  if (save.status === "failed") {
    const { limit, section } = save;
    const text = !limit
      ? t("editor.saveFailed")
      : section
        ? t("limits.invalid_section", { section: t(`editor.sections.${SECTION_NAMES[section] ?? section}`) })
        : message(limit);
    return (
      <span role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
        <CloudOff className="size-3.5 shrink-0" /> {text}
      </span>
    );
  }
  return null;
}

const CONTROL = "h-9";

export function EditorToolbar({
  save,
  flush,
  plan,
  onEmpty,
}: {
  save: SaveState;
  flush: () => Promise<boolean>;
  /** The user's billing plan — gates pro-only templates in the picker. */
  plan: BillingPlan;
  /** Called on an export with nothing written yet, so the shell can reveal the form on mobile. */
  onEmpty?: () => void;
}) {
  const t = useT();
  const cvId = useCvStore((s) => s.cvId);
  const title = useCvStore((s) => s.title);
  const templateId = useCvStore((s) => s.templateId);
  const accentColor = useCvStore((s) => s.accentColor);
  const language = useCvStore((s) => s.data.language);
  const setMeta = useCvStore((s) => s.setMeta);
  const mutate = useCvStore((s) => s.mutate);

  return (
    <div className="flex flex-col gap-2 border-b bg-card/60 px-3 py-2 backdrop-blur sm:px-4 sm:py-2.5">
      {/* Row 1 — identity + primary actions */}
      <div className="flex items-center gap-2 sm:gap-3">
        <Button
          variant="ghost"
          size="icon"
          className={`${CONTROL} shrink-0`}
          aria-label={t("editor.back")}
          render={<Link href="/dashboard" />}
        >
          <ArrowLeft className="size-4" />
        </Button>

        <Input
          value={title}
          onChange={(e) => setMeta({ title: e.target.value })}
          maxLength={MAX_CHARS.short}
          className={`${CONTROL} min-w-0 flex-1 font-medium sm:w-64 sm:flex-none`}
          aria-label={t("editor.titleAria")}
          placeholder={t("editor.titlePlaceholder")}
        />

        <div className="flex shrink-0 items-center gap-2 sm:ml-auto sm:gap-3">
          <ExportMenu cvId={cvId} flush={flush} onEmpty={onEmpty} />
        </div>
      </div>

      {/* Row 2 — formatting controls + save status */}
      <div className="flex items-center gap-2 sm:gap-3">
        <Select
          value={templateId}
          // Guard the change too (not just the disabled item): a free user must
          // never set a pro template, since autosave would then fail server-side
          // with `template_requires_pro`.
          onValueChange={(v) =>
            v &&
            canUseTemplate(plan, v) &&
            setMeta({ templateId: v, accentColor: getTemplate(v).accentColor })
          }
        >
          <SelectTrigger className={`${CONTROL} min-w-0 flex-1 sm:w-44 sm:flex-none`} aria-label={t("editor.templateAria")}>
            <SelectValue>{(id: string) => getTemplate(id).label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {TEMPLATES.map((tpl) => {
              const locked = !canUseTemplate(plan, tpl.id);
              return (
                <SelectItem key={tpl.id} value={tpl.id} disabled={locked}>
                  {tpl.label}
                  {locked && <Crown className="ml-auto text-muted-foreground" aria-label={t("templates.pro")} />}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        <Select
          value={language}
          onValueChange={(v) => v && mutate((d) => { d.language = v as ResumeLanguage; })}
        >
          <SelectTrigger className={`${CONTROL} w-28 shrink-0`} aria-label={t("editor.languageAria")} title={t("editor.languageAria")}>
            <SelectValue>{(v: ResumeLanguage) => localeLabels[v]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {RESUME_LANGUAGES.map((l) => (
              <SelectItem key={l} value={l}>
                {localeLabels[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <label
          className={`${CONTROL} relative flex w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-input`}
          title={t("editor.accentColor")}
          style={{ background: accentColor }}
        >
          <input
            type="color"
            value={accentColor}
            onChange={(e) => setMeta({ accentColor: e.target.value })}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={t("editor.accentColor")}
          />
        </label>

        <div className="ml-auto flex items-center">
          <SaveIndicator save={save} />
        </div>
      </div>
    </div>
  );
}
