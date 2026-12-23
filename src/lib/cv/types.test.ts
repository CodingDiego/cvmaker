import { describe, expect, test } from "bun:test";
import {
  MAX_PHOTO_CHARS,
  readResume,
  resolveSectionOrder,
  resolveSectionTitle,
  resumeSchema,
  resumeTextBytes,
  sampleResume,
} from "./types";

const withPhoto = (photo: string) => {
  const cv = sampleResume();
  cv.header.photo = photo;
  return resumeSchema.safeParse(cv).success;
};

describe("resume document", () => {
  test("only accepts an inline JPEG as photo", () => {
    expect(withPhoto("")).toBe(true);
    expect(withPhoto("data:image/jpeg;base64,/9j/4AAQ==")).toBe(true);
    // The PDF renderer fetches URLs, so these would be requests from our server.
    expect(withPhoto("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(withPhoto("file:///etc/passwd")).toBe(false);
    expect(withPhoto("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(withPhoto("data:image/jpeg;base64,AAAA\nhttp://x")).toBe(false);
    expect(withPhoto(`data:image/jpeg;base64,${"A".repeat(MAX_PHOTO_CHARS)}`)).toBe(false);
  });

  test("a section listed twice renders once", () => {
    const cv = sampleResume();
    cv.sectionOrder = ["experience", "experience", "summary", "experience"];
    expect(resolveSectionOrder(cv).filter((k) => k === "experience")).toHaveLength(1);
    expect(resolveSectionOrder(cv).slice(0, 2)).toEqual(["experience", "summary"]);
  });

  test("headings follow the CV language, and a rename wins", () => {
    const cv = { ...sampleResume(), language: "es" as const };
    expect(resolveSectionTitle(cv, "experience")).toBe("Experiencia");
    cv.sectionTitles = { experience: "Trayectoria" };
    expect(resolveSectionTitle(cv, "experience")).toBe("Trayectoria");
  });

  test("text size counts UTF-8 bytes and leaves the photo out", () => {
    const cv = sampleResume();
    const base = resumeTextBytes(cv);
    cv.header.photo = `data:image/jpeg;base64,${"A".repeat(1000)}`;
    expect(resumeTextBytes(cv)).toBe(base);
    cv.header.fullName += "Ж";
    expect(resumeTextBytes(cv)).toBe(base + 2);
  });

  test("a stored document over today's limits still opens", () => {
    const cv = sampleResume();
    cv.summary = "x".repeat(10_000);
    expect(readResume(cv).summary).toHaveLength(10_000);
  });

  test("a document from before languages and skill objects still opens", () => {
    const skills = [{ id: "s", category: "Tools", items: ["Git", { name: "SQL", level: 80 }] }];
    const cv = readResume({ ...sampleResume(), language: undefined, custom: undefined, summary: "x".repeat(10_000), skills });
    expect(resolveSectionTitle(cv, "experience")).toBe("Experience");
    expect(cv.skills[0]!.items).toEqual([{ name: "Git" }, { name: "SQL", level: 80 }]);
    expect(cv.custom).toEqual([]);
  });

  test("one value over a limit doesn't leave gaps around it", () => {
    const cv = readResume({
      ...sampleResume(),
      header: { fullName: "n".repeat(300) },
      skills: [{ id: "s", category: "c".repeat(300), items: ["Git", "x".repeat(300)] }],
      experience: [{ id: "e", bullets: ["b".repeat(1500)] }],
    });
    expect(cv.header).toMatchObject({ fullName: "n".repeat(300), title: "", photo: "", contact: { email: "" } });
    expect(cv.skills[0]!.items).toEqual([{ name: "Git" }, { name: "x".repeat(300) }]);
    expect(cv.experience[0]).toMatchObject({ company: "", current: false, bullets: ["b".repeat(1500)] });
  });
});
