import { expect, test } from "bun:test";
import { sampleResume, templateStarter } from "@/lib/cv/types";
import { compose, paginate } from "./layout";
import { TEMPLATES } from "./registry";
import { HEIGHT, WIDTH } from "./typography";

for (const { id: templateId } of TEMPLATES) {
  test(`${templateId} omits empty rows, separators and sample content`, () => {
    const data = templateStarter("pt");
    data.experience[0].bullets = ["  "];
    expect(compose(data, { templateId }).paragraphs).toHaveLength(0);
    data.experience[0].role = "Analista";
    data.experience[0].current = true;
    data.header.contact.location = "São Paulo";
    const rows = paginate(compose(data, { templateId }))[0].rows;
    expect(rows.map(row => row.runs.map(run => run.text).join("").toLowerCase()))
      .toEqual(["são paulo", "experiência", "analista"]);
    expect(rows[2].date).toBe("Atual");
  });

  test(`${templateId} wraps long links and keeps headings with their entries`, () => {
    const data = sampleResume();
    data.header.fullName = "Şahin Łódź Nguyễn Αθήνα Дмитрий";
    const url = "https://example.org/" + "W".repeat(460);
    data.projects[0].link = url;
    data.experience = Array.from({ length: 8 }, (_, i) => ({
      ...data.experience[0], id: String(i), role: "Lead " + i,
      bullets: ["Long bullet ".repeat(80), "Second bullet ".repeat(55)],
    }));
    const doc = compose(data, { templateId });
    const pages = paginate(doc);
    const { margin } = doc.design;
    expect(pages.length).toBeGreaterThan(1);
    expect(paginate(doc, true)).toEqual([pages[0]]);
    const runs = pages.flatMap(page => page.rows.flatMap(row => row.runs));
    expect(doc.paragraphs[0].lines.map(line => line.runs[0].text).join(" ")).toBe(data.header.fullName);
    expect(runs.filter(r => r.href === url).map(r => r.text).join("")).toBe(url);
    for (const { rows } of pages) {
      expect(rows.every(r => r.y >= margin && r.y + r.leading <= HEIGHT - margin &&
        r.x >= margin && r.x + r.width <= WIDTH - margin)).toBe(true);
      expect(rows.at(-1)?.runs[0].text).not.toMatch(/^(experience|education|projects|skills|languages|certifications|lead \d|techcorp)/i);
    }
  });
}
