import { PRESENT_LABELS, resolveSectionOrder, resolveSectionTitle, type ResumeData } from "@/lib/cv/types";
import type { Design } from "./designs/types";

export interface Run {
  text: string;
  href?: string;
  bold?: boolean;
}

export interface Block {
  kind: "name" | "title" | "contact" | "section" | "entry" | "detail" | "body" | "bullet" | "link";
  runs: Run[];
  date?: string;
  keepNext?: boolean;
  newItem?: boolean;
}

const join = (values: string[], separator = " · ") => values.map(v => v.trim()).filter(Boolean).join(separator);
const link = (text: string, kind = "url"): Run => ({
  text,
  href: kind === "location" ? undefined
    : kind === "phone" ? "tel:" + text.replace(/[^\d+]/g, "")
    : kind === "email" ? "mailto:" + text
    : /^https?:\/\//i.test(text) ? text : "https://" + text,
});

export function content(data: ResumeData, design: Design) {
  const blocks: Block[] = [];
  function add(kind: Block["kind"], text: string | Run[], options: Partial<Block> = {}) {
    const runs = typeof text === "string" ? [{ text: text.trim() }] : text;
    if (runs.some(r => r.text.trim())) blocks.push({ kind, runs, ...options });
  }
  const { fullName, title, contact } = data.header;
  add("name", fullName);
  add("title", title);
  // Keep contact values intact and group the profile links on a second line.
  for (const keys of [["email", "phone", "location"], ["website", "linkedin", "github"]] as const) {
    const runs: Run[] = [];
    for (const key of keys) {
      const text = contact[key].trim();
      if (text) runs.push(link(text, key));
    }
    add("contact", runs);
  }
  const headerCount = blocks.length;

  function item(build: () => void) {
    const start = blocks.length;
    build();
    if (start === blocks.length) return;
    blocks[start].newItem = true;
    for (let i = start; i < blocks.length - 1; i++) {
      if (["entry", "detail", "link"].includes(blocks[i].kind)) blocks[i].keepNext = true;
    }
  }
  function entry(primary: string, secondary: string, date = "") {
    const label = primary.trim() || secondary.trim();
    const detail = primary.trim() && secondary.trim();
    const runs: Run[] = [{ text: label || date, bold: true }];
    if (design.entry === "inline" && detail) runs.push({ text: "  —  " + detail });
    add("entry", runs, { date: label ? date : "" });
    if (design.entry !== "inline") add("detail", detail);
  }
  function bullets(values: string[]) {
    for (const value of values) add("bullet", value);
  }
  for (const key of new Set(resolveSectionOrder(data))) {
    const start = blocks.length;
    switch (key) {
      case "summary":
        add("body", data.summary);
        break;
      case "experience":
        for (const e of data.experience) item(() => {
          const end = e.current ? PRESENT_LABELS[data.language] : e.endDate;
          entry(e.role, join([e.company, e.location]), join([e.startDate, end], " – "));
          bullets(e.bullets);
        });
        break;
      case "education":
        for (const e of data.education) item(() => {
          entry(join([e.degree, e.field], ", "), join([e.institution, e.location]), join([e.startDate, e.endDate], " – "));
          add("body", e.details);
        });
        break;
      case "skills":
        for (const group of data.skills) {
          const label = group.category.trim();
          const skills = join(group.items.map(s => s.name), ", ");
          add("body", [
            { text: label + (label && skills ? ": " : ""), bold: true },
            { text: skills },
          ]);
        }
        break;
      case "projects":
        for (const p of data.projects) item(() => {
          entry(p.name, "");
          add("link", [link(p.link.trim())]);
          add("body", p.description);
          bullets(p.bullets);
        });
        break;
      case "certifications":
        for (const c of data.certifications) item(() => {
          entry(join([c.name, c.issuer]), "", c.date.trim());
          add("link", [link(c.url.trim())]);
        });
        break;
      case "languages":
        add("body", join(data.languages.map(l => join([l.name, l.level], " — ")), "   ·   "));
        break;
      default:
        bullets(data.custom.find(c => "custom:" + c.id === key)?.items.map(i => i.text) ?? []);
    }
    if (blocks.length > start) {
      const title = resolveSectionTitle(data, key);
      blocks.splice(start, 0, {
        kind: "section", keepNext: true,
        runs: [{ text: design.caps ? title.toUpperCase() : title }],
      });
    }
  }
  return { blocks, headerCount };
}

export function properties(data: ResumeData) {
  const { fullName, title } = data.header;
  return { author: fullName.trim(), title: join([fullName, title], " – "), language: data.language };
}
