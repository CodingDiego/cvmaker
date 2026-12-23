import { Fraunces, Manrope, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

export const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["opsz", "SOFT", "WONK"],
  display: "swap",
});
export const sans = Manrope({ variable: "--font-sans", subsets: ["latin"], display: "swap" });
export const geistMono = Geist_Mono({ variable: "--font-mono", subsets: ["latin"] });

const cvSans = localFont({
  variable: "--cv-Sans",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/LiberationSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "../templates/fonts/LiberationSans-Bold.ttf", weight: "700", style: "normal" },
  ],
});

const cvSerif = localFont({
  variable: "--cv-Serif",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/LiberationSerif-Regular.ttf", weight: "400", style: "normal" },
    { path: "../templates/fonts/LiberationSerif-Bold.ttf", weight: "700", style: "normal" },
    { path: "../templates/fonts/LiberationSerif-Italic.ttf", weight: "400", style: "italic" },
  ],
});

const cvMono = localFont({
  variable: "--cv-Mono",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/LiberationMono-Bold.ttf", weight: "700", style: "normal" },
  ],
});

const cvCarlito = localFont({
  variable: "--cv-Carlito",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/Carlito-Regular.ttf", weight: "400", style: "normal" },
    { path: "../templates/fonts/Carlito-Bold.ttf", weight: "700", style: "normal" },
  ],
});

const cvCaladea = localFont({
  variable: "--cv-Caladea",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/Caladea-Regular.ttf", weight: "400", style: "normal" },
    { path: "../templates/fonts/Caladea-Bold.ttf", weight: "700", style: "normal" },
  ],
});

const cvGelasio = localFont({
  variable: "--cv-Gelasio",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../templates/fonts/Gelasio-Regular.ttf", weight: "400", style: "normal" },
    { path: "../templates/fonts/Gelasio-Bold.ttf", weight: "700", style: "normal" },
    { path: "../templates/fonts/Gelasio-Italic.ttf", weight: "400", style: "italic" },
  ],
});

export const cvFontVariables = [
  cvSans.variable, cvSerif.variable, cvMono.variable, cvCarlito.variable, cvCaladea.variable, cvGelasio.variable,
].join(" ");
