// Each family is paired with its metric-compatible Word equivalent.
export const wordFonts = {
  Sans: "Arial", Serif: "Times New Roman", Mono: "Courier New",
  Carlito: "Calibri", Caladea: "Cambria", Gelasio: "Georgia",
};
export type Face = keyof typeof wordFonts;

export function faces(face: Face): Face[] {
  if (face === "Carlito") return [face, "Sans"];
  if (face === "Caladea" || face === "Gelasio") return [face, "Serif"];
  return [face];
}
