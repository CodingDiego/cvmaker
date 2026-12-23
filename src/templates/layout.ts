import type { ResumeData } from "@/lib/cv/types";
import { content, type Block } from "./content";
import type { RenderOptions } from "./designs/types";
import { wrap, type Line } from "./lines";
import { getDesign } from "./registry";
import { HEIGHT, INDENT, PHOTO, typography, WIDTH, type TypeStyle } from "./typography";

export interface Paragraph extends Block {
  style: TypeStyle;
  leading: number;
  lines: Line[];
  x: number;
  width: number;
  before: number;
  after: number;
}

export function compose(data: ResumeData, options: RenderOptions) {
  const design = getDesign(options.templateId);
  const { blocks, headerCount } = content(data, design);
  const { colors, styles, inset } = typography(design, options.accentColor);
  const { margin, header, entry } = design;
  const photo = /^data:image\/(png|jpe?g);base64,/i.test(data.header.photo) ? data.header.photo : "";
  const position = data.header.photoPosition;
  const side = photo && position !== "center" ? PHOTO + 12 : 0;
  const width = WIDTH - margin * 2;
  const paragraphs: Paragraph[] = blocks.map((block, i) => {
    const { kind } = block;
    const style = { ...styles[kind] };
    const inHead = i < headerCount;
    const previous = blocks[i - 1];
    const track = entry === "track" && ["entry", "detail"].includes(kind);
    let before = style.before;
    let after = style.after ?? 0;
    if (inHead) {
      if (i === 0) {
        style.top = header === "cap" ? 5 : header === "double" || header === "frame" ? 1 : 0;
        before = inset || (style.top ? 8 : 0);
      } else if (kind === "contact" && previous.kind !== "contact") before = 6;
      if (i === headerCount - 1) {
        style.bottom = header === "rule" ? 2 : header === "double" || header === "frame" ? 1 : 0;
        after = inset || (style.bottom ? 8 : 0);
      }
    } else if (previous?.kind === "section") before = 0;
    else if (block.newItem) before = design.itemGap;
    if (track) { style.left = 2; style.inset = 8; }
    const pad = style.inset ?? 0;
    const x = margin + pad + (inHead && position === "left" ? side : 0);
    const available = width - pad * 2 - (inHead ? side : 0);
    const lines = wrap(block, style, available, design.bullet);
    const leading = style.size * (kind === "name" ? 1.16 : kind === "section" && style.fill ? 1.6 : 1.29);
    return { ...block, style, leading, lines, x, width: available, before, after };
  });
  return { design, paragraphs, colors, photo, position, headerCount, inset };
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

interface Sheet {
  boxes: Box[];
  rows: (Line & { x: number; y: number; style: TypeStyle; leading: number; right: number })[];
  photo?: { src: string; x: number; y: number };
}

export function paginate(doc: ReturnType<typeof compose>, firstPageOnly = false) {
  const { design, colors, paragraphs, headerCount, photo, position, inset } = doc;
  const { margin } = design;
  const width = WIDTH - 2 * margin;
  const pages: Sheet[] = [];
  let y = margin;
  function newPage() {
    const sheet: Sheet = { rows: [], boxes: [] };
    if (design.header === "rail") {
      sheet.boxes.push({ x: 0, y: 0, width: 13, height: HEIGHT, color: colors.rule });
    }
    pages.push(sheet);
    y = margin;
    return sheet;
  }
  let page = newPage();
  function box(x: number, top: number, w: number, h: number, color = colors.rule) {
    // Join touching fills and both edges of a frame. Separate rectangles
    // leave hairline gaps when the page is rasterized at fractional scales.
    const previous = page.boxes.slice(-2).find(b =>
      b.x === x && b.width === w && b.color === color && Math.abs(b.y + b.height - top) < 0.001
    );
    if (previous) previous.height = top + h - previous.y;
    else page.boxes.push({ x, y: top, width: w, height: h, color });
  }
  if (photo) {
    const x = position === "center" ? (WIDTH - PHOTO) / 2
      : position === "left" ? margin + inset : WIDTH - margin - inset - PHOTO;
    const offset = position === "center" ? 0 : paragraphs[0]?.before ?? 0;
    page.photo = { src: photo, x, y: y + offset };
    if (position === "center" || !headerCount) y += PHOTO + 6;
  }

  // Reserve all linked header lines and one line of the following paragraph.
  // A paragraph longer than a sheet may still split, even inside a bullet.
  const reserve: number[] = [];
  for (let i = paragraphs.length - 1; i >= 0; i--) {
    const p = paragraphs[i];
    const header = p.keepNext || p.kind === "entry" || p.kind === "detail";
    const own = header ? p.lines.length * p.leading + p.after : p.leading;
    reserve[i] = p.before + own + (p.keepNext ? reserve[i + 1] ?? 0 : 0);
  }
  const end = HEIGHT - margin;
  for (const [i, p] of paragraphs.entries()) {
    const { style, leading, lines, x } = p;
    const head = i < headerCount;
    const needed = reserve[i] > end - margin ? p.before + leading : reserve[i];
    if (y > margin && y + needed > end) {
      if (firstPageOnly) return pages;
      page = newPage();
    }
    let top = y;
    if (y > margin || head) y += p.before;
    if (style.top) box(margin, head ? top : y - 3, width, style.top);
    if (style.dash) box(margin, y - 5, 27, 3);
    for (const [index, line] of lines.entries()) {
      if (y + leading > end) {
        if (firstPageOnly) return pages;
        page = newPage();
        top = y;
      }
      const start = index === 0 && head ? top : y;
      let bottom = y + leading;
      if (head && i === headerCount - 1 && index === lines.length - 1) {
        if (page.photo) bottom = Math.max(bottom, page.photo.y + PHOTO);
        bottom += p.after;
      }
      if (style.fill) box(margin, start, width, bottom - start, style.fill);
      if (style.left) box(margin, start, style.left, bottom - start);
      if (style.right) box(WIDTH - margin - style.right, start, style.right, bottom - start);
      const offset = style.center ? (p.width - line.width) / 2 : p.kind === "bullet" ? INDENT : 0;
      page.rows.push({ ...line, x: x + offset, y, style, leading, right: x + p.width });
      y = bottom;
    }
    if (style.bottom) box(margin, y + (head ? 0 : 1), width, style.bottom);
    if (!head) y += p.after;
  }
  return pages;
}
