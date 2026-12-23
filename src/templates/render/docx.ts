import "server-only";
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, ImageRun, LevelFormat,
  TextWrappingType, LineRuleType, Packer, Paragraph, Tab, TabStopType, TextRun, type ParagraphChild,
} from "docx";
import type { ResumeData } from "@/lib/cv/types";
import { wordFonts } from "@/lib/font-config";
import { properties } from "../content";
import type { RenderOptions } from "../designs/types";
import { compose } from "../layout";
import { HEIGHT, INDENT, PHOTO, WIDTH } from "../typography";

const twips = (pt: number) => Math.round(pt * 20);
const emu = (pt: number) => Math.round(pt * 12700);
const hex = (color: string) => color.slice(1);

export function renderDocx(data: ResumeData, options: RenderOptions): Promise<Buffer> {
  const { design, paragraphs, colors, photo, position, headerCount, inset } = compose(data, options);
  const { title, author, language } = properties(data);
  const margin = twips(design.margin);
  const tab = twips(WIDTH) - 2 * margin;
  const border = (size?: number) => size ? {
    style: BorderStyle.SINGLE, size: Math.round(size * 8), space: 2, color: hex(colors.rule),
  } : undefined;
  const children: Paragraph[] = [];
  let portrait: ImageRun | undefined;
  if (photo) {
    const size = Math.round(PHOTO * 4 / 3);
    const inline = position === "center" || !headerCount;
    const image = new ImageRun({
      type: photo.startsWith("data:image/png") ? "png" : "jpg",
      data: Buffer.from(photo.split(",")[1], "base64"),
      transformation: { width: size, height: size },
      floating: inline ? undefined : {
        horizontalPosition: {
          relative: "margin", offset: emu(position === "left" ? inset : WIDTH - 2 * design.margin - PHOTO - inset),
        },
        verticalPosition: { relative: "margin", offset: emu(paragraphs[0].before) },
        wrap: { type: TextWrappingType.SQUARE, margins: { distL: emu(12), distR: emu(12) } },
      },
    });
    if (inline) children.push(new Paragraph({ alignment: position, keepNext: true, children: [image] }));
    else portrait = image;
  }
  for (const [i, p] of paragraphs.entries()) {
    const { style, kind } = p;
    const section = kind === "section";
    const entry = kind === "entry";
    const bullet = kind === "bullet";
    const font = {
      font: wordFonts[style.face], size: Math.round(style.size * 2), color: hex(style.color),
      bold: !!style.bold, italics: !!style.italic, language: { value: language },
    };
    // Word shades up to the paragraph border. Matching borders preserve the inset.
    const padding = style.fill && style.inset
      ? { style: BorderStyle.SINGLE, size: 4, space: style.inset - 1, color: hex(style.fill) }
      : undefined;
    const headerPadding = i < headerCount ? padding : undefined;
    const runs: ParagraphChild[] = i === 0 && portrait ? [portrait] : [];
    for (const [index, r] of p.runs.entries()) {
      if (!r.text) continue;
      if (index && kind === "contact") runs.push(new TextRun({ ...font, text: "   ·   " }));
      const text = r.text.split(/\r?\n/).map((part, j) => new TextRun({
        ...font, text: part, bold: r.bold || font.bold, break: j ? 1 : undefined,
      }));
      if (r.href) runs.push(new ExternalHyperlink({ link: r.href, children: text }));
      else runs.push(...text);
    }
    if (p.date) runs.push(new TextRun({ ...font, children: [new Tab(), p.date] }));
    children.push(new Paragraph({
      heading: section ? HeadingLevel.HEADING_1 : entry ? HeadingLevel.HEADING_2 : undefined,
      keepNext: section || entry || p.keepNext || i < headerCount - 1,
      keepLines: section || entry,
      widowControl: false,
      alignment: style.center ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: {
        before: i === 0 && headerPadding ? 0 : twips(p.before),
        after: headerPadding ? 0 : twips(p.after),
        line: twips(p.leading), lineRule: LineRuleType.EXACT,
      },
      tabStops: p.date ? [{ type: TabStopType.RIGHT, position: tab - twips(style.inset ?? 0) }] : undefined,
      numbering: bullet ? { reference: "achievements", level: 0 } : undefined,
      indent: style.inset ? { left: twips(style.inset), right: twips(style.inset) } : undefined,
      shading: style.fill ? { fill: hex(style.fill) } : undefined,
      border: {
        top: headerPadding ?? border(style.dash ? 2 : style.top),
        bottom: headerPadding ?? border(style.bottom),
        left: padding ?? border(style.left), right: padding ?? border(style.right),
      },
      children: runs,
    }));
  }
  const doc = new Document({
    title, creator: author, lastModifiedBy: author,
    styles: { default: { document: { run: {
      font: wordFonts[design.body], size: design.size * 2, language: { value: language },
    } } } },
    numbering: { config: [{
      reference: "achievements",
      levels: [{
        level: 0, format: LevelFormat.BULLET, text: design.bullet, alignment: AlignmentType.LEFT,
        style: {
          run: { font: wordFonts[design.body], size: design.size * 2 },
          paragraph: { indent: { left: twips(INDENT), hanging: twips(INDENT) } },
        },
      }],
    }] },
    sections: [{
      properties: { page: {
        size: { width: twips(WIDTH), height: twips(HEIGHT) },
        margin: { top: margin, bottom: margin, left: margin, right: margin },
        borders: design.header === "rail" ? { pageBorderLeft: border(6) } : undefined,
      } },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}
