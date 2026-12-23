import type { CSSProperties } from "react";
import { faces, wordFonts } from "@/lib/font-config";
import { isResumeEmpty, type ResumeData } from "@/lib/cv/types";
import type { RenderOptions } from "../designs/types";
import { compose, paginate } from "../layout";
import { HEIGHT, INDENT, PHOTO, WIDTH } from "../typography";

const px = (pt: number) => pt * 4 / 3;
export const PAGE_WIDTH = px(WIDTH);
export const PAGE_HEIGHT = px(HEIGHT);

interface ResumePreviewProps extends RenderOptions {
  data: ResumeData;
  interactive?: boolean;
  placeholder?: ResumeData;
  firstPageOnly?: boolean;
}

export function ResumePreview({
  data, templateId, accentColor, interactive = true, placeholder, firstPageOnly = false,
}: ResumePreviewProps) {
  // Once typing begins pagination must reflect only what will actually export.
  const sample = placeholder && isResumeEmpty(data);
  const source = sample ? { ...placeholder, language: data.language, sectionOrder: data.sectionOrder } : data;
  const pages = paginate(compose(source, { templateId, accentColor }), firstPageOnly);
  return (
    <div lang={data.language} style={{ width: PAGE_WIDTH, display: "grid", gap: 20 }}>
      {pages.map((page, index) => (
        <div key={index} data-resume-page={index + 1} style={{
          position: "relative", width: PAGE_WIDTH, height: PAGE_HEIGHT, background: "white",
          boxShadow: firstPageOnly ? undefined : "0 2px 12px #0002, 0 0 0 1px #0001",
          fontVariantLigatures: "none", letterSpacing: 0, textAlign: "left", whiteSpace: "pre",
          fontStyle: "normal", textTransform: "none", direction: "ltr",
        }}>
          {page.boxes.map((box, i) => (
            <div key={i} style={{
              position: "absolute", left: px(box.x), top: px(box.y),
              width: px(box.width), height: px(box.height), background: box.color,
            }} />
          ))}
          {page.photo && (
            // eslint-disable-next-line @next/next/no-img-element -- local data URL, same crop as the PDF
            <img src={page.photo.src} alt="" style={{
              position: "absolute", left: px(page.photo.x), top: px(page.photo.y),
              width: px(PHOTO), height: px(PHOTO), objectFit: "cover",
            }} />
          )}
          {page.rows.map(({ x, y, runs, style, leading, marker, date, right, dateWidth }, i) => {
            const css: CSSProperties = {
              position: "absolute", left: px(x), top: px(y), color: style.color,
              fontFamily: faces(style.face).map(f => `var(--cv-${f}, "${wordFonts[f]}")`).join(", "),
              fontStyle: style.italic ? "italic" : "normal",
              fontSize: px(style.size), lineHeight: px(leading) + "px",
              fontWeight: style.bold ? 700 : 400, opacity: sample ? 0.45 : undefined,
            };
            return (
              <div key={i} style={css}>
                {marker && <span style={{ position: "absolute", left: -px(INDENT) }}>{marker}</span>}
                {runs.map((r, j) => {
                  const runStyle = { color: "inherit", textDecoration: "none", fontWeight: r.bold ? 700 : undefined };
                  return r.href && interactive && !sample
                    ? <a key={j} href={r.href} style={runStyle}>{r.text}</a>
                    : <span key={j} style={runStyle}>{r.text}</span>;
                })}
                {date && <span style={{ position: "absolute", left: px(right - x - dateWidth!) }}>{date}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
