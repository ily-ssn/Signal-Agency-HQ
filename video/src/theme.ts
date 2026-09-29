import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// The app's own type: Syne for display, Montserrat for text. Bundled as
// files so the video renders offline and looks the same everywhere.
for (const [family, weight] of [["Syne", "700"], ["Syne", "800"], ["Montserrat", "500"], ["Montserrat", "600"], ["Montserrat", "700"]] as const) {
  loadFont({ family, weight, url: staticFile(`fonts/${family}-${weight}.woff2`) });
}
export const DISPLAY = "Syne, sans-serif";
export const BODY = "Montserrat, sans-serif";

// Ink, paper, one lime — used for signals only, like the product.
export const C = {
  ink: "#0a0a0a",
  surface: "#141416",
  line: "rgba(255,255,255,0.10)",
  text: "#f4f4f5",
  dim: "rgba(244,244,245,0.62)",
  faint: "rgba(244,244,245,0.38)",
  lime: "#cff723",
} as const;

export const FPS = 30;
// Transitions between scenes overlap by this many frames.
export const T = 14;
