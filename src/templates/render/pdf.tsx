import "server-only";
import { Fragment } from "react";
import { faces, wordFonts, type Face } from "@/lib/font-config";
import path from "node:path";
import { Document, Font, Image, Link, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ResumeData } from "@/lib/cv/types";
import { properties } from "../content";
import type { RenderOptions } from "../designs/types";
import { compose, paginate } from "../layout";
import { HEIGHT, INDENT, PHOTO, WIDTH } from "../typography";

for (const family of Object.keys(wordFonts) as Face[]) {
  const prefix = ["Sans", "Serif", "Mono"].includes(family) ? "Liberation" : "";
  const src = (weight: string) => path.join(process.cwd(), "src/templates/fonts", prefix + family + "-" + weight + ".ttf");
  Font.register({ family, src: src("Bold"), fontWeight: 700 });
  if (family !== "Mono") Font.register({ family, src: src("Regular") });
  if (family === "Serif" || family === "Gelasio") Font.register({ family, src: src("Italic"), fontStyle: "italic" });
}

const noHyphenation = (word: string) => [word];

// Fontkit caches glyphs on first use. If Ş comes before S, subsetting can
// cache S as an unlabelled component and omit it from the PDF Unicode map.
// Populate the cmap first, once per local font. Only used glyphs are embedded.
const prepared = new WeakSet<object>();

async function prepareFace(face: Face) {
  const sources = Font.getRegisteredFonts()[face].sources;
  await Promise.all(sources.map(async source => {
    await source.load();
    const font = source.data!;
    if (prepared.has(font)) return;
    for (const point of font.characterSet) {
      // Leave presentation ligatures to shaping so fi/ffi map to separate letters.
      if (point < 0xfb00) font.glyphForCodePoint(point);
    }
    prepared.add(font);
  }));
}

export async function renderPdf(data: ResumeData, options: RenderOptions): Promise<Buffer> {
  const doc = compose(data, options);
  const families = new Set([doc.design.body, doc.design.display].flatMap(faces));
  await Promise.all([...families].map(prepareFace));
  const pages = paginate(doc);
  return renderToBuffer(
    <Document {...properties(data)}>
      {pages.map((page, index) => (
        <Page key={index} size="A4" wrap={false} style={{ width: WIDTH, height: HEIGHT }}>
          {/* react-pdf collapses pages with only absolute children to zero height. */}
          <View style={{ width: WIDTH, height: HEIGHT }} />
          {page.boxes.map((b, i) => (
            <View key={i} style={{
              position: "absolute", left: b.x, top: b.y, width: b.width, height: b.height, backgroundColor: b.color,
            }} />
          ))}
          {page.photo && (
            // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf image
            <Image src={page.photo.src} style={{
              position: "absolute", left: page.photo.x, top: page.photo.y, width: PHOTO, height: PHOTO, objectFit: "cover",
            }} />
          )}
          {page.rows.map(({ x, y, runs, style, leading, marker, date, right, dateWidth }, i) => {
            const text = {
              position: "absolute" as const, left: x, top: y, width: WIDTH,
              fontFamily: faces(style.face), fontStyle: style.italic ? "italic" as const : "normal" as const, fontSize: style.size, color: style.color,
              fontWeight: style.bold ? 700 : 400, lineHeight: leading / style.size,
            };
            return (
              <Fragment key={i}>
                {marker && <Text style={{ ...text, left: x - INDENT }}>{marker}</Text>}
                <Text style={text} hyphenationCallback={noHyphenation}>
                  {runs.map((r, j) => r.href
                    ? <Link key={j} src={r.href} style={{ color: style.color, textDecoration: "none" }}>{r.text}</Link>
                    : r.bold ? <Text key={j} style={{ fontWeight: 700 }}>{r.text}</Text> : r.text)}
                </Text>
                {date && <Text style={{ ...text, left: right - dateWidth! }} hyphenationCallback={noHyphenation}>{date}</Text>}
              </Fragment>
            );
          })}
        </Page>
      ))}
    </Document>,
  );
}
