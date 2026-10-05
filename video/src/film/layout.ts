import { useVideoConfig } from "remotion";
import { measure } from "./theme";

// One description of the film's geometry for both 16:9 and 9:16. Everything
// is in WORLD coordinates: origin at the frame's centre, +y down. Along the
// "axis" (x in landscape, y in portrait) runs the line that connects brands
// to creators; every scene places things as a distance along that line, so
// the vertical cut is the same film turned on its side rather than a rebuild.

export type Vec = { x: number; y: number };

export const useLayout = () => {
  const { width: W, height: H } = useVideoConfig();
  const portrait = H > W;
  const M = portrait ? 84 : 140; // safe margin
  const fs = portrait ? 118 : 148; // Beat 1 statement size
  const along = (s: number, n = 0): Vec => (portrait ? { x: -n, y: s } : { x: s, y: n });

  const brandsW = measure("BRANDS", "display", fs);
  const creatorsW = measure("CREATORS", "display", fs);

  // Where BRANDS and CREATORS come to rest at the end of Beat 1: as far apart
  // as the safe area allows. In portrait they stack, top and bottom.
  const sideS = portrait ? H * 0.27 : 0;
  const brandsC: Vec = portrait ? { x: 0, y: -sideS } : { x: -W / 2 + M + brandsW / 2, y: 0 };
  const creatorsC: Vec = portrait ? { x: 0, y: sideS } : { x: W / 2 - M - creatorsW / 2, y: 0 };
  // Inner ends of the connecting line, a breath away from each word.
  const gapToWord = portrait ? 70 : 48;
  const nodeA = portrait ? -sideS + fs * 0.5 + gapToWord : brandsC.x + brandsW / 2 + gapToWord;
  const nodeB = portrait ? sideS - fs * 0.5 - gapToWord : creatorsC.x - creatorsW / 2 - gapToWord;

  // Beat 3: six stages on the line, and the two sides pushed out to its ends.
  const card = { w: 400, h: 470 };
  const spacing = portrait ? 540 : 470;
  const stageS = (i: number) => (i - 2.5) * spacing;
  const endInner = 2.5 * spacing + (portrait ? card.h : card.w) / 2 + 110;

  return {
    W, H, portrait, M, fs, along,
    brandsW, creatorsW, brandsC, creatorsC, nodeA, nodeB,
    card, spacing, stageS, endInner,
    markSize: portrait ? 230 : 210,
  };
};
export type Layout = ReturnType<typeof useLayout>;
