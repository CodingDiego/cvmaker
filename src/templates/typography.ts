import type { Face } from "@/lib/font-config";
import type { Block } from "./content";
import type { Design } from "./designs/types";

export const WIDTH = 595.28;
export const HEIGHT = 841.89;
export const INDENT = 14;
export const PHOTO = 58;

const ink = "#202834";
const secondary = "#414d5b";
const white = "#ffffff";

function palette(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const color = (values: number[]) => "#" + values.map(c => c.toString(16).padStart(2, "0")).join("");
  // White on accent and accent on white share the same contrast ratio.
  const shade = [...rgb];
  while (true) {
    const [r, g, b] = shade.map(c => c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
    if (1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5) break;
    shade.forEach((c, i) => { shade[i] = Math.floor(c * 0.96); });
  }
  return { accent: color(shade), tint: color(rgb.map(c => Math.round(230 + c * 25 / 255))), rule: hex };
}

export interface TypeStyle {
  face: Face;
  size: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  center?: boolean;
  before: number;
  after?: number;
  inset?: number;
  fill?: string;
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  dash?: boolean;
}

export function typography(d: Design, override?: string) {
  const colors = palette(override && /^#[0-9a-f]{6}$/i.test(override) ? override : d.meta.accentColor);
  const { accent, tint } = colors;
  const { header, heading, size } = d;
  const band = header === "band" || header === "banner";
  const center = ["center", "double", "banner", "frame"].includes(header);
  const inset = band || header === "soft" || header === "frame" ? 13 : 0;
  const head: TypeStyle = {
    face: d.body, size, color: band ? white : secondary, before: 0, center, inset,
    fill: band ? accent : header === "soft" ? tint : undefined,
    left: header === "frame" ? 1 : 0, right: header === "frame" ? 1 : 0,
  };
  const base: TypeStyle = { face: d.body, size, color: ink, before: 2 };
  const section: TypeStyle = {
    face: d.display, size: d.headingSize, bold: true, color: accent, before: d.gap, after: 4,
  };
  switch (heading) {
    case "underline": section.bottom = 0.75; section.after = 6; break;
    case "overline": section.top = 1.5; break;
    case "tick": section.left = 3; section.inset = 7; break;
    case "wash": section.fill = tint; section.inset = 5; section.color = ink; break;
    case "solid": section.fill = accent; section.inset = 6; section.color = white; break;
    case "center": section.center = true; break;
    case "dash": section.dash = true; break;
  }
  const styles: Record<Block["kind"], TypeStyle> = {
    name: {
      ...head, size: d.nameSize, face: d.display === "Mono" ? d.body : d.display, bold: header !== "double",
      color: band ? white : ["plain", "center", "cap", "soft"].includes(header) ? ink : accent,
    },
    title: { ...head, italic: header === "double", size: size + 2.5, color: band ? white : header === "soft" ? ink : accent, before: 1 },
    contact: { ...head, size: Math.max(9, size - 1), before: 1 },
    section,
    entry: { ...base, size: size + 0.5 },
    detail: { ...base, italic: d.body === "Gelasio", color: secondary, before: 0 },
    body: base,
    link: { ...base, color: accent, size: Math.max(9, size - 1), before: 0 },
    bullet: base,
  };
  return { colors, styles, inset };
}
