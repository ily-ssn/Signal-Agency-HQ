import React from "react";
import { Layout } from "./layout";
import { At, faceStyle, MaskWord, Reveal } from "./parts";
import { STAGES } from "./StageCard";
import { C } from "./theme";
import { EASE, k } from "./time";
import { arrive, T } from "./timeline";

// Screen-space words that sit OVER the moving world: the line that says
// what Signal is (Beat 2) and the running caption for each stage (Beat 3).
// Kept out of the 3D space so they stay flat, sharp and readable.

export const Overlay: React.FC<{ t: number; L: Layout }> = ({ t, L }) => {
  const cx = L.W / 2, cy = L.H / 2;
  const P = L.portrait;
  const kickerY = P ? cy - 760 : cy - 215;
  const copyY = P ? cy + 690 : cy + 200;

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {t > T.kicker - 0.1 && t < T.copyOut + 1 ? (
        <At x={cx} y={kickerY}>
          <Reveal text="Creator partnerships agency" t={t} tIn={T.kicker} tOut={T.copyOut} stagger={0.06} face="label" size={P ? 19 : 22} color={C.dim} />
        </At>
      ) : null}
      {t > T.copyIn - 0.1 && t < T.copyOut + 1.2 ? (
        <At x={cx} y={copyY} style={{ textAlign: "center" }}>
          <Reveal text="One agency." t={t} tIn={T.copyIn} tOut={T.copyOut} face="body" size={P ? 52 : 60} color={C.text} />
          <div style={{ height: 10 }} />
          <Reveal text="Both sides of the deal." t={t} tIn={T.copy2In} tOut={T.copyOut + 0.08} face="body" size={P ? 52 : 60} color={C.dim} />
        </At>
      ) : null}

      {/* Portrait: the stages fill the frame, so the caption gets a scrim. */}
      {P ? (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 520, pointerEvents: "none",
          background: `linear-gradient(to top, ${C.ink} 30%, rgba(10,10,10,0))`,
          opacity: k(t, arrive(0) - 0.6, arrive(0) - 0.2) * (1 - k(t, T.pullBack[0] + 0.5, T.pullBack[0] + 1.1)) }} />
      ) : null}
      {STAGES.map((s, i) => {
        const tIn = arrive(i) - 0.22;
        const tOut = i < STAGES.length - 1 ? arrive(i + 1) - 0.58 : T.pullBack[0] + 0.5;
        if (t < tIn - 0.05 || t > tOut + 0.6) return null;
        return (
          <div key={i} style={{ position: "absolute", left: L.M, bottom: L.M - 6 }}>
            <div style={{ ...faceStyle("label", 16), color: C.dim, marginBottom: 18, display: "flex", gap: 14 }}>
              <MaskWord t={t} tIn={tIn} tOut={tOut} dur={0.6} durOut={0.3}>
                <span style={{ color: C.teal }}>{String(i + 1).padStart(2, "0")}</span>
                <span> / 06</span>
              </MaskWord>
            </div>
            <Reveal text={s.caption} t={t} tIn={tIn + 0.05} tOut={tOut} stagger={0.05} face="body" size={P ? 56 : 62} color={C.text} />
          </div>
        );
      })}

      {/* A quiet frame line on the stage sequence, like a viewfinder. */}
      <FrameMarks t={t} L={L} />
    </div>
  );
};

const FrameMarks: React.FC<{ t: number; L: Layout }> = ({ t, L }) => {
  const o = k(t, T.tilt[0] + 0.4, T.tilt[1], EASE.out) * (1 - k(t, T.collapse[0], T.collapse[0] + 0.5, EASE.in));
  if (o <= 0) return null;
  const m = L.M - 52;
  const len = 26;
  const corner = (x: number, y: number, sx: number, sy: number) => (
    <div key={`${x}${y}`} style={{ position: "absolute", left: x, top: y, width: len, height: len,
      borderLeft: sx > 0 ? `2px solid ${C.dim}` : undefined, borderRight: sx < 0 ? `2px solid ${C.dim}` : undefined,
      borderTop: sy > 0 ? `2px solid ${C.dim}` : undefined, borderBottom: sy < 0 ? `2px solid ${C.dim}` : undefined,
      transform: `translate(${sx < 0 ? -len : 0}px, ${sy < 0 ? -len : 0}px)` }} />
  );
  return (
    <div style={{ position: "absolute", inset: 0, opacity: o * 0.5 }}>
      {corner(m, m, 1, 1)}
      {corner(L.W - m, m, -1, 1)}
      {corner(m, L.H - m, 1, -1)}
      {corner(L.W - m, L.H - m, -1, -1)}
      <div style={{ position: "absolute", right: m + 40, top: m + 2, ...faceStyle("label", 14), color: C.dim }}>Brand → Creator</div>
    </div>
  );
};
