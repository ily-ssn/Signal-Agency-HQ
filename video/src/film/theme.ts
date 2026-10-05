import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { ADVANCE } from "./metrics";

// Signal's three type registers, as on withsignal.agency: Big Shoulders for
// statements, Syne for labels, Montserrat for sentences. Bundled locally so
// the film renders offline and identically everywhere.
const FACES = [
  ["Big Shoulders Display", "800", "BigShoulders-800"],
  ["Syne", "700", "Syne-700"],
  ["Montserrat", "600", "Montserrat-600"],
] as const;
for (const [family, weight, file] of FACES) {
  loadFont({ family, weight, url: staticFile(`fonts/${file}.woff2`) });
}

export const FONT = {
  display: "'Big Shoulders Display', sans-serif",
  label: "Syne, sans-serif",
  body: "Montserrat, sans-serif",
} as const;

// From src/index.css after the turquoise rebrand. Turquoise is a signal, not
// a fill: it marks what is connected, active or important, and little else.
export const C = {
  paper: "#f3f5f4",
  paperEdge: "#d9dedd",
  ink: "#0a0a0a",
  inkLift: "#11161a",
  slate: "#13181d",
  slateHi: "#1a2128",
  line: "#232b35",
  text: "#f3f5f7",
  dim: "#a6b0bb",
  inkText: "#0d181d",
  inkDim: "rgba(13,24,29,0.55)",
  teal: "#2dd4bf",
  tealDeep: "#17616b", // the accent as text on paper (light-mode --accent-text)
} as const;

type Face = keyof typeof ADVANCE;
/** Width in px of `text` set in `face` at `size`, with optional tracking in em. */
export const measure = (text: string, face: Face, size: number, trackingEm = 0) => {
  const table = ADVANCE[face];
  let em = 0;
  for (const ch of text) em += (table[ch] ?? 0.5) + trackingEm;
  return em * size;
};
