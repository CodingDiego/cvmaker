import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";
import { resolveSectionOrder, resolveSectionTitle, resumeSchema, sampleResume, templateStarter, type ResumeData } from "@/lib/cv/types";
import { TEMPLATES } from "@/templates/registry";
import { renderDocx } from "./docx";
import { renderPdf } from "./pdf";

/**
 * What an ATS sees. The expected text is built here from the document alone, on
 * purpose: these checks must not share code with the renderers they check.
 */
const squash = (s: string) => s.normalize("NFC").replace(/\s+/g, "").toLowerCase();

const FIELDS: Record<string, (d: ResumeData) => string[]> = {
  summary: (d) => [d.summary],
  experience: (d) =>
    d.experience.flatMap((e) => [e.role, e.company, e.location, e.startDate, e.current ? "" : e.endDate, ...e.bullets]),
  education: (d) => d.education.flatMap((e) => [e.degree, e.field, e.institution, e.location, e.startDate, e.endDate, e.details]),
  skills: (d) => d.skills.flatMap((g) => [g.category, ...g.items.map((i) => i.name)]),
  projects: (d) => d.projects.flatMap((p) => [p.name, p.link, p.description, ...p.bullets]),
  certifications: (d) => d.certifications.flatMap((c) => [c.name, c.issuer, c.date, c.url]),
  languages: (d) => d.languages.flatMap((l) => [l.name, l.level]),
};

function expectInOrder(raw: string, d: ResumeData) {
  const text = squash(raw);
  let at = 0;
  for (const value of [d.header.fullName, d.header.title, ...Object.values(d.header.contact)]) {
    const found = text.indexOf(squash(value), at);
    if (found < 0) throw new Error(`missing or out of order in the header: ${value.slice(0, 80)}`);
    at = found + squash(value).length;
  }
  for (const key of resolveSectionOrder(d)) {
    const values = (FIELDS[key]?.(d) ?? d.custom.find((c) => `custom:${c.id}` === key)!.items.map((i) => i.text))
      .map(squash)
      .filter(Boolean);
    if (!values.length) continue;
    const heading = squash(resolveSectionTitle(d, key));
    at = text.indexOf(heading, at);
    if (at < 0) throw new Error(`missing or out of order: heading of ${key}`);
    at += heading.length;
    let end = at;
    for (const value of values) {
      const found = text.indexOf(value, at);
      if (found < 0) throw new Error(`missing in ${key}: ${value.slice(0, 80)}`);
      end = Math.max(end, found + value.length);
    }
    at = end;
  }
}

function long(): ResumeData {
  const d = sampleResume();
  const [job] = d.experience;
  d.experience = Array.from({ length: 9 }, (_, i) => ({
    ...job!, id: `e${i}`, role: `Principal engineer ${i}`, company: `Company ${i}`, startDate: `${2024 - i * 2}`, endDate: `${2026 - i * 2}`, current: i === 0,
    bullets: Array.from({ length: 5 }, (_, j) => `Result ${i}.${j}: cut the cost of running the platform by moving batch work to spot capacity, and wrote down how, so that four other teams could do the same without help.`),
  }));
  d.custom = [{ id: "awards", title: "Awards", items: [{ id: "a", text: "Speaker of the year, 2023" }] }];
  d.sectionOrder = ["custom:awards", "skills", "experience", "summary", "education"];
  return d;
}

function multilingual(): ResumeData {
  const d = sampleResume();
  d.language = "es";
  // An accented capital first, then words that start with the plain letter.
  d.header.fullName = "Şahin Łukasz İbrahim Nguyễn-Ñandú";
  d.header.title = "Kỹ sư phần mềm · Программист · Μηχανικός";
  d.summary = "Senior. Coordinó equipos en São Paulo, Kraków, İstanbul, Đà Nẵng, Αθήνα и Київ. “Comillas”, l’apostrophe — y 20 % más.";
  d.experience[0]!.bullets = ["Zażółć gęślą jaźń: office, affine, ffi, fl, fi, ĳ.", "Съешь же ещё этих мягких французских булок."];
  d.sectionTitles = { experience: "Trayectoria laboral" };
  return d;
}

function messy(): ResumeData {
  const d = sampleResume();
  d.header.fullName = "Maximiliano Wolfeschlegelsteinhausenbergerdorff-Montgomery de la Santísima Trinidad";
  d.header.contact.website = `https://example.com/${"a-very-long-path/".repeat(20)}`;
  d.summary = `First line\nsecond line & <b>not markup</b> "quoted" ${"unbroken".repeat(40)}`;
  d.experience[0]!.bullets = ["", "  ", "Kept", "tab\tand no-break\u00a0space"];
  d.experience.push({ id: "only-dates", company: "", role: "", location: "", startDate: "2001", endDate: "2002", current: false, bullets: [] });
  d.education[0]!.degree = "";
  d.skills.push({ id: "nocat", category: "", items: [{ name: "Loose skill" }, { name: "" }] });
  d.certifications.push({ id: "c9", name: "", issuer: "Issuer only", date: "", url: "" });
  return resumeSchema.parse(d);
}

const CASES = { sample: sampleResume(), long: long(), multilingual: multilingual(), messy: messy() };
const PAGE = { width: 595.28, height: 841.89 };

describe.each(TEMPLATES.map((t) => t.id))("%s", (templateId) => {
  test.each(Object.entries(CASES))("%s: PDF text is complete, in order and on the page", async (name, data) => {
    const pdf = await getDocumentProxy(new Uint8Array(await renderPdf(data, { templateId })));
    const { text } = await extractText(pdf, { mergePages: true });
    expectInOrder(text, data);
    expect(text).not.toMatch(/undefined|\bNaN\b|\[object|□/);
    if (name === "sample") expect(pdf.numPages).toBe(1);
    if (name === "long") expect(pdf.numPages).toBeGreaterThan(1);

    for (let n = 1; n <= pdf.numPages; n++) {
      const items = (await (await pdf.getPage(n)).getTextContent()).items.filter((i) => "str" in i && i.str.trim());
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        if (!("str" in item)) continue;
        const [, , , , x, y] = item.transform as number[];
        if (x! < 20 || x! + item.width > PAGE.width - 20 || y! < 20 || y! > PAGE.height - 20) {
          throw new Error(`page ${n}: "${item.str}" runs off the page (${x}, ${y}, width ${item.width})`);
        }
      }
    }
  });

  test.each(Object.entries(CASES))("%s: DOCX has the same text, real headings and no tables", async (_, data) => {
    const zip = await JSZip.loadAsync(await renderDocx(data, { templateId }));
    const xml = await zip.file("word/document.xml")!.async("string");
    const text = xml
      .replace(/<w:(?:tab|br)\/>|<\/w:p>/g, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&(lt|gt|quot|apos|amp);/g, (_m, e: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[e]!);
    expectInOrder(text, data);
    const sections = resolveSectionOrder(data).filter((k) => FIELDS[k]?.(data).some((v) => v.trim()) ?? true);
    expect(xml.match(/w:val="Heading1"/g)).toHaveLength(sections.length);
    expect(xml).not.toMatch(/<w:tbl>|<w:txbxContent>/);
  });

  test("an untouched draft exports without sample text", async () => {
    const data = templateStarter("en");
    const { text } = await extractText(new Uint8Array(await renderPdf(data, { templateId })), { mergePages: true });
    expect(text.trim()).toBe("");
    expect((await renderDocx(data, { templateId })).length).toBeGreaterThan(0);
  });
});

test("control characters and split emoji never reach a file", () => {
  const cv = sampleResume();
  cv.summary = "a\u0000b\u0007c\nd \ud83d";
  expect(resumeSchema.parse(cv).summary).toBe("abc\nd ");
});
