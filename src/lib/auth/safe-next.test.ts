import { expect, test } from "bun:test";
import { DEFAULT_NEXT, safeNext } from "./safe-next";

test("keeps app paths", () => {
  expect(safeNext("/start/compacto?x=1")).toBe("/start/compacto?x=1");
});

test.each(["//evil.test", "/\t/evil.test", "/\n/evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "", null])(
  "sends %p to the dashboard",
  (value) => expect(safeNext(value)).toBe(DEFAULT_NEXT),
);
