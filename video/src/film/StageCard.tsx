import React from "react";
import { C } from "./theme";
import { faceStyle } from "./parts";
import { EASE, k, mix } from "./time";

// Six stages of a partnership, each a tile with an abstract glyph. The glyphs
// are diagrams of the idea, not fake product UI: no numbers, names, faces or
// results. `a` is how far Signal has worked the stage (0 → 1).

export const STAGES = [
  { title: "DISCOVER", caption: "Right creator." },
  { title: "MATCH", caption: "Right brand." },
  { title: "NEGOTIATE", caption: "Fair terms." },
  { title: "BRIEF", caption: "One clear brief." },
  { title: "MANAGE", caption: "One place to run it." },
  { title: "DELIVER", caption: "Clear partnership." },
] as const;

type Tone = { bg: string; border: string; text: string; dim: string; stroke: string; accentStroke: string };
const INK: Tone = { bg: C.slate, border: C.line, text: C.text, dim: C.dim, stroke: "rgba(166,176,187,0.42)", accentStroke: C.teal };
const PAPER: Tone = { bg: "#eef1f0", border: "rgba(13,24,29,0.08)", text: C.inkText, dim: "rgba(13,24,29,0.55)", stroke: "rgba(13,24,29,0.28)", accentStroke: C.tealDeep };

const seg = (a: number, i: number, n: number) => Math.min(1, Math.max(0, a * n - i));

const Glyph: React.FC<{ i: number; a: number; tone: Tone }> = ({ i, a, tone }) => {
  const sw = 3;
  switch (i) {
    case 0: {
      // A field of possibilities; a scan finds the few that fit.
      const scanX = mix(-10, 330, EASE.inOut(Math.min(1, a * 1.3)));
      const picks = [3, 9, 16];
      return (
        <>
          {Array.from({ length: 21 }, (_, j) => {
            const x = 40 + (j % 7) * 40, y = 50 + Math.floor(j / 7) * 40;
            const lit = picks.includes(j) && scanX > x;
            const p = lit ? k(scanX, x, x + 60, EASE.out) : 0;
            return (
              <g key={j}>
                <circle cx={x} cy={y} r={7} fill={lit ? C.teal : tone.stroke} opacity={lit ? 1 : 0.7} />
                {p > 0 ? <circle cx={x} cy={y} r={7 + p * 11} fill="none" stroke={tone.accentStroke} strokeWidth={2} opacity={1 - p * 0.55} /> : null}
              </g>
            );
          })}
          {a > 0 && a < 0.95 ? <line x1={scanX} x2={scanX} y1={22} y2={158} stroke={tone.accentStroke} strokeWidth={2} opacity={0.6} /> : null}
        </>
      );
    }
    case 1: {
      // Two sides move until they overlap; the overlap is the match.
      const m = EASE.inOut(a);
      const d = mix(92, 34, m);
      return (
        <>
          <defs>
            <clipPath id={`m-${i}`}><circle cx={160 - d} cy={90} r={58} /></clipPath>
          </defs>
          <circle cx={160 + d} cy={90} r={58} fill={C.teal} clipPath={`url(#m-${i})`} opacity={k(a, 0.55, 1)} />
          <circle cx={160 - d} cy={90} r={58} fill="none" stroke={tone.text} strokeWidth={sw} />
          <circle cx={160 + d} cy={90} r={58} fill="none" stroke={tone.stroke} strokeWidth={sw} />
        </>
      );
    }
    case 2: {
      // Two positions, worked towards one agreed point.
      const m = EASE.inOut(Math.min(1, a * 1.15));
      const agreed = k(a, 0.8, 1);
      return (
        <>
          <line x1={20} x2={300} y1={60} y2={60} stroke={tone.stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={20} x2={300} y1={120} y2={120} stroke={tone.stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={20} x2={mix(40, 160, m)} y1={60} y2={60} stroke={tone.text} strokeWidth={sw} strokeLinecap="round" />
          <line x1={mix(280, 160, m)} x2={300} y1={120} y2={120} stroke={tone.text} strokeWidth={sw} strokeLinecap="round" />
          <line x1={160} x2={160} y1={34} y2={146} stroke={agreed > 0 ? C.teal : tone.stroke} strokeWidth={2} strokeDasharray="4 6" opacity={0.5 + agreed * 0.5} />
          <circle cx={mix(40, 160, m)} cy={60} r={12} fill={agreed > 0.5 ? C.teal : tone.text} />
          <circle cx={mix(280, 160, m)} cy={120} r={12} fill={agreed > 0.5 ? C.teal : tone.text} />
        </>
      );
    }
    case 3: {
      // A brief, written line by line, then signed off.
      const widths = [104, 88, 104, 58];
      const ok = k(a, 0.78, 1, EASE.lock);
      return (
        <>
          <rect x={98} y={10} width={124} height={160} rx={12} fill="none" stroke={tone.stroke} strokeWidth={sw} />
          {widths.map((w, j) => (
            <line key={j} x1={116} x2={116 + w * EASE.out(seg(a * 1.15, j, 4))} y1={46 + j * 26} y2={46 + j * 26}
              stroke={j === 0 ? tone.text : tone.stroke} strokeWidth={j === 0 ? 6 : 4} strokeLinecap="round" />
          ))}
          <g transform={`translate(222 150) scale(${ok})`}>
            <circle r={22} fill={C.teal} />
            <path d="M-9 0 l6 6 l12 -13" fill="none" stroke={C.inkText} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      );
    }
    case 4: {
      // Moving parts on one timeline, carried forward together.
      const prog = EASE.inOut(a);
      const bars = [[40, 150, 38], [110, 230, 70], [180, 290, 102]];
      return (
        <>
          {bars.map(([x1, x2, y], j) => (
            <g key={j}>
              <rect x={x1} y={y - 9} width={x2 - x1} height={18} rx={9} fill={tone.stroke} opacity={0.5} />
              <rect x={x1} y={y - 9} width={Math.max(0, Math.min(x2, mix(30, 290, prog)) - x1)} height={18} rx={9} fill={j === 1 ? C.teal : tone.text} opacity={j === 1 ? 1 : 0.9} />
            </g>
          ))}
          <line x1={30} x2={290} y1={145} y2={145} stroke={tone.stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={30} x2={mix(30, 290, prog)} y1={145} y2={145} stroke={tone.accentStroke} strokeWidth={sw} strokeLinecap="round" />
          {[30, 117, 203, 290].map((x, j) => (
            <circle key={j} cx={x} cy={145} r={8} fill={mix(30, 290, prog) >= x - 1 ? C.teal : tone.bg} stroke={mix(30, 290, prog) >= x - 1 ? C.teal : tone.stroke} strokeWidth={sw} />
          ))}
        </>
      );
    }
    default: {
      // Delivered: the ring closes, the tick lands.
      const ring = EASE.inOut(Math.min(1, a * 1.2));
      const tick = k(a, 0.75, 1, EASE.out);
      const C2 = 2 * Math.PI * 62;
      return (
        <>
          <circle cx={160} cy={90} r={62} fill="none" stroke={tone.stroke} strokeWidth={sw} />
          <circle cx={160} cy={90} r={62} fill="none" stroke={C.teal} strokeWidth={sw + 2} strokeLinecap="round"
            strokeDasharray={C2} strokeDashoffset={C2 * (1 - ring)} transform="rotate(-90 160 90)" />
          <path d="M134 92 l18 18 l36 -40" fill="none" stroke={tone.text} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round"
            pathLength={1} strokeDasharray={1} strokeDashoffset={1 - tick} />
        </>
      );
    }
  }
};

export const StageCard: React.FC<{ i: number; a: number; w: number; h: number }> = ({ i, a, w, h }) => {
  const tone = i === 1 || i === 4 ? PAPER : INK;
  const on = k(a, 0, 0.25);
  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: 36,
        background: tone.bg,
        boxShadow: `inset 0 0 0 ${1 + on}px ${on > 0.02 ? `rgba(45,212,191,${0.15 + on * 0.55})` : tone.border}, 0 40px 80px -30px rgba(0,0,0,0.55)`,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", left: 34, top: 32, ...faceStyle("label", 17), color: tone.dim }}>
        {String(i + 1).padStart(2, "0")}
      </div>
      <div style={{ position: "absolute", right: 34, top: 36, width: 14, height: 14, borderRadius: 99,
        boxShadow: `inset 0 0 0 2px ${on > 0.02 ? C.teal : tone.stroke}`, background: a > 0.85 ? C.teal : "transparent" }} />
      <svg viewBox="0 0 320 180" width={w - 68} height={(w - 68) * 180 / 320} style={{ position: "absolute", left: 34, top: 92 }}>
        <Glyph i={i} a={a} tone={tone} />
      </svg>
      <div style={{ position: "absolute", left: 34, bottom: 34, ...faceStyle("display", 78), color: tone.text }}>{STAGES[i].title}</div>
    </div>
  );
};
