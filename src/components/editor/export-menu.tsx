"use client";

import { useState } from "react";
import { Download, FileText, FileType, Loader2, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLimitMessage } from "@/components/use-limit-message";
import type { LimitInfo } from "@/lib/billing/entitlements";
import { useCvStore } from "@/lib/cv/store";
import { isResumeEmpty } from "@/lib/cv/types";
import { useT } from "@/i18n/provider";

const FORMATS = [
  { format: "pdf", icon: FileText },
  { format: "docx", icon: FileType },
  { format: "zip", icon: Package },
] as const;

type Format = (typeof FORMATS)[number]["format"];

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Safari reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ExportMenu({
  cvId,
  flush,
  onEmpty,
}: {
  cvId: string;
  /** Saves pending edits; exports render the stored document. */
  flush: () => Promise<boolean>;
  /** Called when there is nothing to export yet. */
  onEmpty?: () => void;
}) {
  const t = useT();
  const { showLimit } = useLimitMessage();
  const [pending, setPending] = useState(false);

  async function download(format: Format) {
    if (isResumeEmpty(useCvStore.getState().data)) {
      onEmpty?.();
      toast.error(t("editor.export.empty"));
      return;
    }
    setPending(true);
    try {
      if (!(await flush())) {
        toast.error(t("editor.export.unsaved"));
        return;
      }
      const res = await fetch(`/api/cvs/${cvId}/export?format=${format}`);
      if (!res.ok) {
        const { limit } = (await res.json().catch(() => ({}))) as { limit?: LimitInfo };
        if (limit) showLimit(limit);
        else toast.error(t("editor.export.failed"));
        return;
      }
      const name = /filename\*=UTF-8''([^;]+)/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
      saveBlob(await res.blob(), name ? decodeURIComponent(name) : `CV.${format}`);
    } catch {
      toast.error(t("editor.export.failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        render={<Button variant="default" size="sm" className="h-9" aria-label={t("editor.export.button")} />}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        <span className="hidden sm:inline">{t("editor.export.button")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("editor.export.downloadAs")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {FORMATS.map(({ format, icon: Icon }) => (
            <DropdownMenuItem key={format} onClick={() => void download(format)}>
              <Icon className="size-4" /> {t(`editor.export.${format}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
