import type { Design } from "./types";

export const FREE_DESIGNS: Design[] = [
  {
    meta: {
      id: "clasico-ats", label: "Classic ATS", access: "free", categoryKey: "business", accentColor: "#23364b",
      description: {
        en: "A centered serif heading and fine rules for law and finance.",
        es: "Encabezado centrado con serifas y líneas finas para derecho y finanzas.",
        pt: "Cabeçalho centralizado com serifa e linhas finas para direito e finanças.",
      },
    },
    body: "Serif", display: "Serif", header: "center", heading: "underline", entry: "stack",
    nameSize: 28, headingSize: 11, size: 11, gap: 14, itemGap: 10, margin: 44, bullet: "•", caps: true,
  },
  {
    meta: {
      id: "moderno-acento", label: "Modern", access: "free", categoryKey: "tech", accentColor: "#2156a6",
      description: {
        en: "A strong color band and clear role titles for product managers.",
        es: "Franja de color y cargos destacados para gestión de producto.",
        pt: "Faixa de cor e cargos em destaque para gestão de produtos.",
      },
    },
    body: "Carlito", display: "Sans", header: "band", heading: "plain", entry: "stack",
    nameSize: 29, headingSize: 14, size: 10.5, gap: 14, itemGap: 9, margin: 39, bullet: "•", caps: false,
  },
  {
    meta: {
      id: "tecnico-dev", label: "Technical", access: "free", categoryKey: "tech", accentColor: "#116254",
      description: {
        en: "Monospaced headings and compact project details for engineers.",
        es: "Títulos monoespaciados y proyectos en formato compacto para ingeniería.",
        pt: "Títulos monoespaçados e projetos em formato compacto para engenharia.",
      },
    },
    body: "Sans", display: "Mono", header: "cap", heading: "tick", entry: "inline",
    nameSize: 25, headingSize: 11, size: 10.5, gap: 16, itemGap: 9, margin: 40, bullet: "–", caps: true,
  },
  {
    meta: {
      id: "esencial", label: "Essential", access: "free", categoryKey: "business", accentColor: "#404751",
      description: {
        en: "Generous spacing and a simple hierarchy for first jobs and internships.",
        es: "Espaciado amplio y jerarquía sencilla para primeros empleos y pasantías.",
        pt: "Espaçamento amplo e hierarquia simples para primeiros empregos e estágios.",
      },
    },
    body: "Carlito", display: "Carlito", header: "plain", heading: "plain", entry: "stack",
    nameSize: 31, headingSize: 15, size: 11, gap: 17, itemGap: 10, margin: 49, bullet: "•", caps: false,
  },
  {
    meta: {
      id: "compacto", label: "Compact", access: "free", categoryKey: "business", accentColor: "#343c47",
      description: {
        en: "Tight spacing and inline employers for long careers.",
        es: "Espaciado reducido y empresas junto al cargo para trayectorias largas.",
        pt: "Espaçamento reduzido e empresas ao lado do cargo para carreiras longas.",
      },
    },
    body: "Sans", display: "Sans", header: "rule", heading: "wash", entry: "inline",
    nameSize: 22, headingSize: 10, size: 9.5, gap: 10, itemGap: 6, margin: 33, bullet: "–", caps: true,
  },
  {
    meta: {
      id: "acento-lateral", label: "Margin", access: "free", categoryKey: "design", accentColor: "#994626",
      description: {
        en: "A bold margin and understated headings for architects and planners.",
        es: "Margen marcado y títulos discretos para arquitectura y urbanismo.",
        pt: "Margem marcada e títulos discretos para arquitetura e urbanismo.",
      },
    },
    body: "Sans", display: "Gelasio", header: "rail", heading: "overline", entry: "stack",
    nameSize: 33, headingSize: 14, size: 10.5, gap: 15, itemGap: 9, margin: 46, bullet: "–", caps: false,
  },
];
