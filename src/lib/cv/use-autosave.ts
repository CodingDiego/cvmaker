"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { Autosaver, type SaveOutcome, type SaveState } from "./autosaver";
import type { CvDetail } from "./cv-queries";
import { useCvStore } from "./store";

async function putCv({ cvId, ...body }: CvDetail): Promise<SaveOutcome> {
  try {
    const res = await fetch(`/api/cvs/${cvId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return { ok: true };
    const problem = (await res.json().catch(() => ({}))) as Pick<
      Extract<SaveOutcome, { ok: false }>,
      "limit" | "section"
    >;
    return { ok: false, retry: res.status === 429 || res.status >= 500, ...problem };
  } catch {
    return { ok: false, retry: true }; // offline
  }
}

/**
 * Saves the store's document as the user edits. `flush` resolves to whether the
 * server has the latest version (exports render what is stored).
 */
export function useAutosave(): { save: SaveState; flush: () => Promise<boolean> } {
  const queryClient = useQueryClient();
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [{ saver, edited }] = useState(() => {
    // Its own copy of the document: a save that finishes after the user has left
    // must not read the store, which may already hold another CV.
    let cv: CvDetail;
    let revision = 0;
    const saver = new Autosaver({
      revision: () => revision,
      put: async () => {
        const sent = cv;
        const outcome = await putCv(sent);
        if (outcome.ok) {
          // Reopening the editor or the dashboard must show this version.
          queryClient.setQueryData(queryKeys.cvs.detail(sent.cvId), sent);
          void queryClient.invalidateQueries({ queryKey: queryKeys.cvs.list() });
        }
        return outcome;
      },
      onState: setSave,
    });
    const edited = (next: CvDetail, nextRevision: number) => {
      cv = next;
      revision = nextRevision;
      saver.changed();
    };
    return { saver, edited };
  });

  useEffect(() => {
    // Edits only count up; loading a CV into the store starts again from zero.
    const unsubscribe = useCvStore.subscribe(({ cvId, title, templateId, accentColor, data, revision }, prev) => {
      if (revision > prev.revision) edited({ cvId, title, templateId, accentColor, data }, revision);
    });
    const warn = (e: BeforeUnloadEvent) => {
      if (saver.dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", warn);
      void saver.flush();
    };
  }, [saver, edited]);

  return { save, flush: () => saver.flush() };
}
