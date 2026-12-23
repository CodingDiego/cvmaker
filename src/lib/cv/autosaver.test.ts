import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { Autosaver, type SaveOutcome, type SaveState } from "./autosaver";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

function setup(outcomes: SaveOutcome[] = []) {
  let revision = 0;
  const saved: number[] = [];
  const states: SaveState["status"][] = [];
  let release: (() => void) | null = null;
  const saver = new Autosaver({
    revision: () => revision,
    put: () =>
      new Promise((resolve) => {
        const sending = revision;
        release = () => {
          const outcome = outcomes.shift() ?? { ok: true };
          if (outcome.ok) saved.push(sending);
          resolve(outcome);
        };
      }),
    onState: (s) => states.push(s.status),
  });
  const settle = async () => {
    release?.();
    release = null;
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const edit = () => {
    revision++;
    saver.changed();
  };
  return { saver, saved, states, edit, settle, inFlight: () => release !== null };
}

describe("autosaver", () => {
  test("saves once after a pause in typing", async () => {
    const s = setup();
    s.edit();
    jest.advanceTimersByTime(1000);
    s.edit();
    jest.advanceTimersByTime(1000);
    expect(s.inFlight()).toBe(false);
    jest.advanceTimersByTime(500);
    await s.settle();
    expect(s.saved).toEqual([2]);
    expect(s.states).toEqual(["saving", "saved"]);
  });

  test("an edit made while saving is saved afterwards, one request at a time", async () => {
    const s = setup();
    s.edit();
    jest.advanceTimersByTime(1500);
    s.edit();
    await s.settle();
    expect(s.saved).toEqual([1]);
    expect(s.saver.dirty).toBe(true);
    jest.advanceTimersByTime(1500);
    await s.settle();
    expect(s.saved).toEqual([1, 2]);
    expect(s.saver.dirty).toBe(false);
  });

  test("typing without pauses still saves", () => {
    const s = setup();
    for (let i = 0; i < 11; i++) {
      s.edit();
      jest.advanceTimersByTime(1000);
    }
    expect(s.inFlight()).toBe(true);
  });

  test("a refused save keeps the edits and retries when the limit resets", async () => {
    const resetAt = new Date(Date.now() + 30_000).toISOString();
    const s = setup([{ ok: false, retry: true, limit: { reason: "too_fast", resetAt } }]);
    s.edit();
    jest.advanceTimersByTime(1500);
    await s.settle();
    expect(s.saver.dirty).toBe(true);
    expect(s.states.at(-1)).toBe("failed");
    jest.advanceTimersByTime(30_000);
    await s.settle();
    expect(s.saved).toEqual([1]);
  });

  test("flush reports whether the server has the latest version", async () => {
    const s = setup([{ ok: false, retry: false }]);
    s.edit();
    const failed = s.saver.flush();
    await s.settle();
    expect(await failed).toBe(false);
    s.edit();
    const ok = s.saver.flush();
    await s.settle();
    expect(await ok).toBe(true);
    expect(s.saved).toEqual([2]);
  });
});
