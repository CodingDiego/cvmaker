import { faces } from "@/lib/font-config";
import advances from "./fonts/advances.json";
import type { Block, Run } from "./content";
import type { TypeStyle } from "./typography";
import { INDENT } from "./typography";

// Generated from each bundled TTF's Unicode cmap and hmtx tables. Each key
// groups characters by advance width, in the font's own units per em.
const metrics = new Map<string, Map<string, number>>();
for (const [font, data] of Object.entries(advances)) {
  const [units, groups] = data as [number, Record<string, string>];
  const widths = new Map<string, number>();
  for (const [width, chars] of Object.entries(groups)) {
    for (const char of chars) widths.set(char, Number(width) / units);
  }
  metrics.set(font, widths);
}

function widths(style: TypeStyle, bold?: boolean) {
  const suffix = style.italic ? "-Italic" : style.bold || bold ? "-Bold" : "-Regular";
  const [primary, fallback] = faces(style.face).map(face => metrics.get(face + suffix)!);
  return (c: string) => primary.get(c) ?? fallback?.get(c);
}

export interface Line {
  runs: Run[];
  width: number;
  date?: string;
  dateWidth?: number;
  marker?: string;
}

// Keep whole words, contact values and links together when possible. Only
// break inside a token if the token alone is wider than the column.
export function wrap(block: Block, style: TypeStyle, available: number, bullet: string): Line[] {
  const limit = available - (block.kind === "bullet" ? INDENT : 0) - 2;
  const lines: Line[] = [];
  let line: Line = { runs: [], width: 0 };
  function flush() {
    if (line.runs.length) lines.push(line);
    line = { runs: [], width: 0 };
  }
  function append(run: Run, text: string, width: number) {
    const last = line.runs.at(-1);
    if (last && last.href === run.href && last.bold === run.bold) last.text += text;
    else line.runs.push({ ...run, text });
    line.width += width;
  }
  let space = "";
  for (const run of block.runs) {
    const map = widths(style, run.bold);
    const advance = (char: string) => map(char)! * style.size;
    const measure = (s: string) => Array.from(s).reduce((n, c) => n + advance(c), 0);
    const safe = Array.from(run.text.normalize("NFC"), c =>
      c === "\n" || map(c) !== undefined ? c : /\s/u.test(c) ? " " : "□"
    ).join("");
    const contact = block.kind === "contact";
    if (contact && line.width) space = "   ·   ";
    const tokens = contact && measure(safe) <= limit ? [safe] : safe.split(/(\n| +)/);
    for (const token of tokens) {
      if (!token) continue;
      if (token === "\n") { flush(); space = ""; continue; }
      if (token.startsWith(" ")) { space = token; continue; }
      const width = measure(token);
      if (line.width + measure(space) + width > limit) flush();
      if (line.width && space) append(contact ? { text: "" } : run, space, measure(space));
      space = "";
      if (width <= limit) append(run, token, width);
      else for (const char of token) {
        const w = advance(char);
        if (line.width + w > limit) flush();
        append(run, char, w);
      }
    }
  }
  flush();
  if (block.kind === "bullet" && lines.length) lines[0].marker = bullet;
  if (block.date) {
    const dateLines = wrap({ kind: "body", runs: [{ text: block.date }] }, style, available, bullet);
    const last = lines.at(-1);
    if (last && dateLines.length === 1 && last.width + dateLines[0].width + 12 <= limit) {
      last.date = dateLines[0].runs[0].text;
      last.dateWidth = dateLines[0].width;
    } else lines.push(...dateLines);
  }
  return lines;
}
