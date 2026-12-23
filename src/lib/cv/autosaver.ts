import type { LimitInfo } from "@/lib/billing/entitlements";

const DEBOUNCE_MS = 1500;
/** Someone typing without a pause still gets saved this often. */
const MAX_WAIT_MS = 10_000;
const RETRY_MS = 5000;

export type SaveOutcome =
  | { ok: true }
  /** `retry: false` means only another edit can fix it (e.g. text too long). */
  | { ok: false; retry: boolean; limit?: LimitInfo; section?: string };

export type SaveState =
  | { status: "idle" | "saving" | "saved" }
  | { status: "failed"; limit?: LimitInfo; section?: string };

interface Deps {
  /** Monotonic edit counter of the document. */
  revision: () => number;
  /** Persist the current document. Must resolve, never reject. */
  put: () => Promise<SaveOutcome>;
  onState: (state: SaveState) => void;
}

/**
 * Debounced, serialized saving. At most one request is in flight, a failed save
 * keeps the document dirty and is retried, and `flush()` lets a caller (export,
 * leaving the page) wait until the server has the latest version.
 */
export class Autosaver {
  private savedRevision = 0;
  private dirtySince: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;

  constructor(private deps: Deps) {}

  get dirty(): boolean {
    return this.deps.revision() !== this.savedRevision;
  }

  /** Call after every edit. */
  changed(): void {
    if (!this.dirty) return;
    this.dirtySince ??= Date.now();
    this.schedule(Math.min(DEBOUNCE_MS, Math.max(0, this.dirtySince + MAX_WAIT_MS - Date.now())));
  }

  /** Save now. Resolves to whether the server has everything. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.running) await this.running;
    if (!this.dirty) return true;
    this.running ??= this.save().finally(() => {
      this.running = null;
    });
    await this.running;
    return !this.dirty;
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private async save(): Promise<void> {
    const revision = this.deps.revision();
    this.dirtySince = null;
    this.deps.onState({ status: "saving" });
    const outcome = await this.deps.put();
    if (outcome.ok) {
      this.savedRevision = revision;
      this.deps.onState({ status: "saved" });
      this.changed();
      return;
    }
    this.deps.onState({ status: "failed", limit: outcome.limit, section: outcome.section });
    if (outcome.retry) {
      const reset = outcome.limit?.resetAt ? Date.parse(outcome.limit.resetAt) - Date.now() : 0;
      this.schedule(Math.max(RETRY_MS, reset));
    }
  }
}
