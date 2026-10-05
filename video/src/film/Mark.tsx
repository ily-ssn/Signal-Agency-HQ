import React from "react";
import { Img, staticFile } from "remotion";

// The Signal mark is two leaves that hook into each other: an S made of two
// halves. The film uses that literally — one half arrives from the brands
// side, the other from the creators side, and the mark is what they make
// together. The halves are cut from the official artwork along the gap
// between them, so the assembled mark is pixel-identical to the logo.
const UPPER = "polygon(0 0, 100% 0, 100% 37.2%, 69.7% 37.2%, 27.5% 70%, 0 79.8%)";
const LOWER = "polygon(0 79.8%, 27.5% 70%, 69.7% 37.2%, 100% 37.2%, 100% 100%, 0 100%)";
const ASPECT = 1091 / 1128;

export const SignalMark: React.FC<{
  size: number; //       height in px
  p?: number; //         0 = halves apart, 1 = assembled
  spread?: number; //    how far apart the halves start
  vertical?: boolean; // halves arrive from top/bottom instead of left/right
  glow?: number;
  opacity?: number;
}> = ({ size, p = 1, spread = 300, vertical = false, glow = 0, opacity = 1 }) => {
  const w = size * ASPECT;
  const off = (1 - p) * spread;
  const tilt = (1 - p) * 14;
  const leaf = (clip: string, sign: -1 | 1): React.CSSProperties => ({
    position: "absolute",
    inset: 0,
    width: w,
    height: size,
    clipPath: clip,
    transform: `translate(${vertical ? 0 : sign * off}px, ${vertical ? sign * off : 0}px) rotate(${sign * tilt}deg)`,
    filter: p < 0.98 ? `blur(${(1 - p) * 6}px)` : undefined,
    opacity: Math.min(1, p * 2.2),
  });
  return (
    <div style={{ position: "relative", width: w, height: size, opacity }}>
      {glow > 0 ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: size * 2.6,
            height: size * 2.6,
            transform: "translate(-50%, -50%)",
            background: "radial-gradient(closest-side, rgba(45,212,191,0.32), rgba(45,212,191,0.08) 55%, transparent)",
            opacity: glow,
          }}
        />
      ) : null}
      <Img src={staticFile("signal-mark-hi.png")} style={leaf(UPPER, -1)} />
      <Img src={staticFile("signal-mark-hi.png")} style={leaf(LOWER, 1)} />
    </div>
  );
};
export const MARK_ASPECT = ASPECT;
