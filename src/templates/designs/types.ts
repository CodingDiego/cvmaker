import type { Locale } from "@/i18n/config";
import type { Face } from "@/lib/font-config";

export interface DesignMeta {
  id: string;
  label: string;
  description: Record<Locale, string>;
  access: "free" | "pro";
  accentColor: string;
  categoryKey: string;
}

/** All distances and type sizes are in points. */
export interface Design {
  meta: DesignMeta;
  body: Face;
  display: Face;
  header: "center" | "band" | "cap" | "plain" | "rule" | "rail" | "double" |
    "soft" | "poster" | "banner" | "frame";
  heading: "underline" | "plain" | "tick" | "wash" | "overline" | "center" | "dash" | "solid";
  entry: "stack" | "inline" | "track";
  nameSize: number;
  headingSize: number;
  size: number;
  gap: number;
  itemGap: number;
  margin: number;
  bullet: "•" | "–";
  caps: boolean;
}

export interface RenderOptions {
  templateId: string;
  accentColor?: string;
}
