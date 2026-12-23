import { z } from "zod";

/**
 * Structured, ATS-friendly resume document. Stored as JSONB in `cvs.data` and
 * consumed by all three renderers (HTML preview, react-pdf, docx).
 */

/**
 * Size limits. They are generous next to a real CV and exist so one document
 * can't pin a render or fill the database. Checked on every write; reads go
 * through {@link readResume}, which never refuses a stored document.
 */
export const MAX_TEXT_BYTES = 64 * 1024;
export const MAX_PHOTO_CHARS = 64 * 1024;
export const MAX_CHARS = { short: 200, url: 500, bullet: 1000, long: 2000, summary: 3000 } as const;

/**
 * Drop what Postgres and Word can't store: control characters, and half of an
 * emoji left over when pasted text is cut at a length limit.
 */
const clean = (value: string) =>
  value.toWellFormed().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd-\uffff]/g, "");

export const cleanText = (max: number) => z.string().max(max).transform(clean);
const text = (max: number) => cleanText(max).default("");
const short = text(MAX_CHARS.short);
const url = text(MAX_CHARS.url);
const long = text(MAX_CHARS.long);
const id = z.string().regex(/^[\w-]{1,64}$/);
const bullets = z.array(cleanText(MAX_CHARS.bullet)).max(20).default([]);

export const contactSchema = z.object({
  email: short,
  phone: short,
  location: short,
  website: url,
  linkedin: url,
  github: url,
});

export const experienceSchema = z.object({
  id,
  company: short,
  role: short,
  location: short,
  startDate: short,
  endDate: short,
  current: z.boolean().default(false),
  bullets,
});

export const educationSchema = z.object({
  id,
  institution: short,
  degree: short,
  field: short,
  location: short,
  startDate: short,
  endDate: short,
  details: long,
});

/** Old documents hold skills as plain strings. */
export const skillItemSchema = z.preprocess(
  (v) => (typeof v === "string" ? { name: v } : v),
  // `level` is no longer shown. It stays so that saving an old CV doesn't erase it.
  z.object({ name: short, level: z.number().min(0).max(100).optional() }),
);

export const skillGroupSchema = z.object({
  id,
  category: short,
  items: z.array(skillItemSchema).max(40).default([]),
});

export const projectSchema = z.object({
  id,
  name: short,
  link: url,
  description: long,
  bullets,
});

export const certificationSchema = z.object({
  id,
  name: short,
  issuer: short,
  date: short,
  url,
});

export const languageSchema = z.object({ id, name: short, level: short });

export const customSectionSchema = z.object({
  id,
  title: short,
  items: z
    .array(z.object({ id, text: text(MAX_CHARS.bullet) }))
    .max(100)
    .default([]),
});

export const RESUME_LANGUAGES = ["en", "es", "pt"] as const;
export type ResumeLanguage = (typeof RESUME_LANGUAGES)[number];

/** The fixed, built-in section keys in their default order. */
export const BUILT_IN_SECTIONS = [
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "languages",
] as const;

const MAX_CUSTOM_SECTIONS = 10;

export const resumeSchema = z.object({
  // Language the CV is written in. Drives the default section headings, the
  // "Present" label and the document language of the exports, independently of
  // the language the site is shown in.
  language: z.enum(RESUME_LANGUAGES).default("en"),
  header: z.object({
    fullName: short,
    title: short,
    // Optional profile photo, resized client-side. Only an inline JPEG is
    // accepted: the PDF renderer would fetch a URL from our server.
    photo: z
      .string()
      .max(MAX_PHOTO_CHARS)
      .regex(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2})?$/)
      .default(""),
    photoPosition: z.enum(["left", "center", "right"]).default("left"),
    contact: contactSchema.default(() => contactSchema.parse({})),
  }),
  summary: text(MAX_CHARS.summary),
  experience: z.array(experienceSchema).max(30).default([]),
  education: z.array(educationSchema).max(20).default([]),
  skills: z.array(skillGroupSchema).max(20).default([]),
  projects: z.array(projectSchema).max(30).default([]),
  certifications: z.array(certificationSchema).max(50).default([]),
  languages: z.array(languageSchema).max(30).default([]),
  custom: z.array(customSectionSchema).max(MAX_CUSTOM_SECTIONS).default([]),
  // User overrides for built-in section headings (e.g. rename "Education" to
  // "Studies"). An empty/absent value falls back to the default label in
  // SECTION_LABELS. Custom sections carry their own title.
  sectionTitles: z.partialRecord(z.enum(BUILT_IN_SECTIONS), short).default({}),
  // Section render order. Built-in keys (see BUILT_IN_SECTIONS) plus custom
  // sections referenced as `custom:<id>`, so custom sections can be reordered
  // freely among the built-in ones.
  sectionOrder: z
    .array(z.string().regex(/^[\w:-]{1,80}$/))
    .max(BUILT_IN_SECTIONS.length + MAX_CUSTOM_SECTIONS)
    .default([...BUILT_IN_SECTIONS]),
});

/**
 * Parse a stored document, filling defaults for fields added since it was saved.
 * A value that breaks today's limits is kept as it is, down to the single field,
 * so nothing is lost and everything around it is still filled in.
 */
export function readResume(stored: unknown): ResumeData {
  return read(resumeSchema, stored) as ResumeData;
}

function read(schema: z.core.$ZodType, value: unknown): unknown {
  const parsed = z.safeParse(schema, value);
  if (parsed.success) return parsed.data;
  if (schema instanceof z.ZodDefault) return read(schema.unwrap(), value);
  // The only pipe around an object is the one for skills once stored as strings.
  if (schema instanceof z.ZodPipe && schema.out instanceof z.ZodObject) {
    return read(schema.out, typeof value === "string" ? { name: value } : value);
  }
  if (schema instanceof z.ZodArray && Array.isArray(value)) return value.map((item) => read(schema.element, item));
  if (schema instanceof z.ZodObject) {
    const fields = Object.entries<z.core.$ZodType>(schema.shape);
    return Object.fromEntries(fields.map(([key, field]) => [key, read(field, (value as Record<string, unknown>)?.[key])]));
  }
  return value;
}

/** UTF-8 size of everything but the photo, which has its own limit. */
export function resumeTextBytes(data: ResumeData): number {
  const withoutPhoto = { ...data, header: { ...data.header, photo: "" } };
  return new TextEncoder().encode(JSON.stringify(withoutPhoto)).length;
}

/** Default headings per CV language: the plain names ATS parsers look for. */
export const SECTION_LABELS: Record<ResumeLanguage, Record<string, string>> = {
  en: {
    summary: "Summary",
    experience: "Experience",
    education: "Education",
    skills: "Skills",
    projects: "Projects",
    certifications: "Certifications",
    languages: "Languages",
    custom: "Section",
  },
  es: {
    summary: "Resumen",
    experience: "Experiencia",
    education: "Educación",
    skills: "Habilidades",
    projects: "Proyectos",
    certifications: "Certificaciones",
    languages: "Idiomas",
    custom: "Sección",
  },
  pt: {
    summary: "Resumo",
    experience: "Experiência",
    education: "Formação",
    skills: "Habilidades",
    projects: "Projetos",
    certifications: "Certificações",
    languages: "Idiomas",
    custom: "Seção",
  },
};

/** End-date label for a current role, in the CV's language. */
export const PRESENT_LABELS: Record<ResumeLanguage, string> = {
  en: "Present",
  es: "Actualidad",
  pt: "Atual",
};

/**
 * Display title for a section, honoring user renames of built-in headings and
 * each custom section's own title. Used by every renderer (preview, PDF, DOCX)
 * so a rename flows through to exports.
 */
export function resolveSectionTitle(data: ResumeData, key: string): string {
  if (key.startsWith("custom:")) {
    const c = data.custom.find((s) => `custom:${s.id}` === key);
    return c?.title?.trim() || SECTION_LABELS[data.language].custom!;
  }
  return data.sectionTitles[key as BuiltInSection]?.trim() || SECTION_LABELS[data.language][key] || key;
}

/** Whether a section currently holds any real (non-empty) content. */
export function sectionHasContent(data: ResumeData, key: string): boolean {
  switch (key) {
    case "summary":
      return !!data.summary.trim();
    case "experience":
      return data.experience.some(
        (e) => e.role || e.company || e.location || e.startDate || e.endDate || e.bullets.some(Boolean),
      );
    case "education":
      return data.education.some(
        (e) => e.institution || e.degree || e.field || e.location || e.details || e.startDate || e.endDate,
      );
    case "skills":
      return data.skills.some((g) => g.category || g.items.some((it) => it.name.trim()));
    case "projects":
      return data.projects.some((p) => p.name || p.description || p.link || p.bullets.some(Boolean));
    case "certifications":
      return data.certifications.some((c) => c.name || c.issuer || c.date || c.url);
    case "languages":
      return data.languages.some((l) => l.name || l.level);
    default:
      if (key.startsWith("custom:")) {
        const c = data.custom.find((s) => `custom:${s.id}` === key);
        return !!c && (!!c.title.trim() || c.items.some((i) => i.text.trim()));
      }
      return true;
  }
}

/** Build the resolved render order: stored order first, then any missing keys. */
export function resolveSectionOrder(data: ResumeData): string[] {
  const order = data.sectionOrder.filter(
    (k) =>
      BUILT_IN_SECTIONS.includes(k as (typeof BUILT_IN_SECTIONS)[number]) ||
      (k.startsWith("custom:") && data.custom.some((c) => `custom:${c.id}` === k)),
  );
  const missingBuiltIns = BUILT_IN_SECTIONS.filter((k) => !order.includes(k));
  const missingCustom = data.custom
    .map((c) => `custom:${c.id}`)
    .filter((k) => !order.includes(k));
  // A key listed twice must not render its section twice.
  return [...new Set([...order, ...missingBuiltIns, ...missingCustom])];
}

export type BuiltInSection = (typeof BUILT_IN_SECTIONS)[number];
export type Contact = z.infer<typeof contactSchema>;
export type Experience = z.infer<typeof experienceSchema>;
export type Education = z.infer<typeof educationSchema>;
export type SkillItem = z.infer<typeof skillItemSchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Certification = z.infer<typeof certificationSchema>;
export type Language = z.infer<typeof languageSchema>;
export type CustomSection = z.infer<typeof customSectionSchema>;
export type ResumeData = z.infer<typeof resumeSchema>;

/**
 * The document a CV is seeded with when created from a template. It mirrors the
 * *structure* of {@link sampleResume} — same section items, same ids — but every
 * editable value is blank. The sample then doubles as the placeholder source
 * (`PLACEHOLDER_RESUME`), so the editor can show example text as a placeholder
 * (matched by id) that vanishes the moment the user types a real value, while
 * the stored/exported document only ever contains what the user actually wrote.
 */
export function templateStarter(language: ResumeLanguage = "en"): ResumeData {
  const s = sampleResume();
  return resumeSchema.parse({
    language,
    header: {
      fullName: "",
      title: "",
      photo: "",
      photoPosition: s.header.photoPosition,
      contact: {},
    },
    summary: "",
    experience: s.experience.map((e) => ({
      id: e.id,
      company: "",
      role: "",
      location: "",
      startDate: "",
      endDate: "",
      current: false,
      bullets: [],
    })),
    education: s.education.map((e) => ({
      id: e.id,
      institution: "",
      degree: "",
      field: "",
      location: "",
      startDate: "",
      endDate: "",
      details: "",
    })),
    skills: s.skills.map((g) => ({ id: g.id, category: "", items: [] })),
    projects: s.projects.map((p) => ({ id: p.id, name: "", link: "", description: "", bullets: [] })),
    certifications: s.certifications.map((c) => ({ id: c.id, name: "", issuer: "", date: "", url: "" })),
    languages: s.languages.map((l) => ({ id: l.id, name: "", level: "" })),
    custom: [],
    sectionOrder: s.sectionOrder,
  });
}

/** A friendly sample document so a new CV isn't blank. */
export function sampleResume(): ResumeData {
  return resumeSchema.parse({
    header: {
      fullName: "Alex Morgan",
      title: "Senior Software Engineer",
      contact: {
        email: "alex.morgan@email.com",
        phone: "+1 (555) 012-3456",
        location: "San Francisco, CA",
        website: "alexmorgan.dev",
        linkedin: "linkedin.com/in/alexmorgan",
        github: "github.com/alexmorgan",
      },
    },
    summary:
      "Senior software engineer with 8+ years building scalable web platforms. Specialized in TypeScript, React, and distributed systems, with a track record of leading teams and shipping high-impact products.",
    experience: [
      {
        id: "exp-1",
        company: "TechCorp",
        role: "Senior Software Engineer",
        location: "San Francisco, CA",
        startDate: "2021",
        endDate: "",
        current: true,
        bullets: [
          "Led migration of a monolith to a microservices architecture, reducing deploy time by 70%.",
          "Mentored 5 engineers and established frontend testing standards adopted org-wide.",
          "Built a real-time analytics dashboard serving 2M+ daily events.",
        ],
      },
      {
        id: "exp-2",
        company: "StartupXYZ",
        role: "Software Engineer",
        location: "Remote",
        startDate: "2018",
        endDate: "2021",
        current: false,
        bullets: [
          "Shipped the core billing system processing $10M+ in annual revenue.",
          "Improved API latency by 45% through query optimization and caching.",
        ],
      },
    ],
    education: [
      {
        id: "edu-1",
        institution: "University of California, Berkeley",
        degree: "B.S.",
        field: "Computer Science",
        location: "Berkeley, CA",
        startDate: "2014",
        endDate: "2018",
        details: "",
      },
    ],
    skills: [
      {
        id: "sk-1",
        category: "Languages",
        items: [
          { name: "TypeScript" },
          { name: "JavaScript" },
          { name: "Python" },
          { name: "Go" },
        ],
      },
      {
        id: "sk-2",
        category: "Frameworks",
        items: [
          { name: "React" },
          { name: "Next.js" },
          { name: "Node.js" },
        ],
      },
      {
        id: "sk-3",
        category: "Tools",
        items: [
          { name: "PostgreSQL" },
          { name: "Redis" },
          { name: "Docker" },
          { name: "AWS" },
        ],
      },
    ],
    projects: [
      {
        id: "prj-1",
        name: "OpenResume",
        link: "github.com/alexmorgan/openresume",
        description: "An open-source resume builder with 3k+ GitHub stars.",
        bullets: [],
      },
    ],
    certifications: [
      {
        id: "cert-1",
        name: "AWS Solutions Architect",
        issuer: "Amazon",
        date: "2022",
        url: "credly.com/badges/alexmorgan-aws",
      },
    ],
    languages: [
      { id: "lng-1", name: "English", level: "Native" },
      { id: "lng-2", name: "Spanish", level: "Professional" },
    ],
    custom: [],
  });
}

/**
 * Whether a resume carries no user-entered content yet — a fresh draft created
 * from a template (see {@link templateStarter}) before anything is typed. Used by
 * the dashboard to swap in sample content so a blank draft still previews the
 * template design instead of an empty page.
 */
export function isResumeEmpty(data: ResumeData): boolean {
  const h = data.header;
  const headerHasContent =
    !!h.fullName.trim() ||
    !!h.title.trim() ||
    !!h.photo ||
    Object.values(h.contact).some((v) => typeof v === "string" && v.trim().length > 0);
  if (headerHasContent) return false;

  const keys = [...BUILT_IN_SECTIONS, ...data.custom.map((c) => `custom:${c.id}`)];
  return !keys.some((key) => sectionHasContent(data, key));
}
