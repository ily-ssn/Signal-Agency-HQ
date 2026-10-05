import React from "react";
import { useCurrentFrame } from "remotion";
import { Layout } from "./layout";
import { MARK_ASPECT, SignalMark } from "./Mark";
import { faceStyle } from "./parts";
import { C, measure } from "./theme";
import { EASE, k, mix } from "./time";
import { T } from "./timeline";

// Beat 4. The stack has become a point; the point draws out into a line,
// and the line is the edge every statement emerges from and returns to —
// the same thread that connected brands and creators, now underlining what
// it is for. Then it closes into the mark, and the mark into the lockup.

type Line = { words: string[]; accent?: string; glitch?: string };

const Statement: React.FC<{
  t: number; L: Layout; size: number; tIn: number; tOut: number; top: Line; bottom: Line;
}> = ({ t, size, tIn, tOut, top, bottom }) => {
  const frame = useCurrentFrame();
  const lineH = size * 0.86;
  const gapToRule = size * 0.13;
  const row = (line: Line, above: boolean, delay: number) => (
    <div style={{
      position: "absolute", left: "50%", transform: "translateX(-50%)",
      top: above ? -gapToRule - lineH - size * 0.06 : gapToRule, height: lineH + size * 0.12,
      overflow: "hidden", display: "flex", gap: size * 0.2, whiteSpace: "pre",
    }}>
      {line.words.map((w, i) => {
        const p = k(t, tIn + delay + i * 0.07, tIn + delay + i * 0.07 + 0.75, EASE.out);
        const q = k(t, tOut + (line.words.length - 1 - i) * 0.04, tOut + (line.words.length - 1 - i) * 0.04 + 0.4, EASE.in);
        const off = (1 - p + q) * 125 * (above ? 1 : -1);
        // "NOISE" arrives scrambled — sliced and offset — and settles clean.
        const g = line.glitch === w ? 1 - k(t, tIn + delay + 0.25, tIn + delay + 0.85, EASE.out) : 0;
        const jitter = (n: number) => (g > 0 ? Math.sin(frame * 2.7 + n * 13.1) * g * size * 0.09 : 0);
        const color = line.accent === w ? C.teal : C.text;
        return (
          <div key={i} style={{ ...faceStyle("display", size), color, position: "relative",
            transform: `translateY(${off}%)`, filter: p < 0.99 ? `blur(${(1 - p) * 8}px)` : undefined }}>
            {g > 0.01 ? (
              <>
                <span style={{ visibility: "hidden" }}>{w}</span>
                {[0, 1, 2].map((n) => (
                  <span key={n} style={{ position: "absolute", left: jitter(n), top: 0,
                    clipPath: `inset(${n * 33.3}% 0 ${100 - (n + 1) * 33.4}% 0)`, color: n === 1 ? C.teal : color }}>{w}</span>
                ))}
              </>
            ) : w}
          </div>
        );
      })}
    </div>
  );
  return (
    <>
      {row(top, true, 0)}
      {row(bottom, false, 0.16)}
    </>
  );
};

export const Payoff: React.FC<{ t: number; L: Layout }> = ({ t, L }) => {
  if (t < T.rule[0]) return null;
  const P = L.portrait;
  const size = P ? 128 : 192;
  const ruleFull = Math.min(L.W - 2 * L.M, measure("WITHOUT THE NOISE.", "display", size) + 120);
  const ruleW = ruleFull * k(t, T.rule[0], T.rule[1], EASE.out) * (1 - k(t, T.ruleOut[0], T.ruleOut[1], EASE.inOut));
  const push = mix(1, 1.04, k(t, T.say1, T.unsay2 + 0.4, EASE.linear));

  // Lockup: the mark at the site's proportions (word size S, mark 1.4 S wide).
  const mh = P ? 160 : 212;
  const S = (mh * MARK_ASPECT) / 1.4;
  const gap = S * 0.42;
  const wordW = measure("Signal", "display", S, -0.04);
  const total = mh * MARK_ASPECT + gap + wordW;
  const assemble = k(t, T.lockup[0], T.lockup[1], EASE.lock);
  const slide = k(t, T.wordmark[0], T.wordmark[1], EASE.inOut);
  // The word is uncovered only once the mark has moved clear of it.
  const wipe = k(slide, 0.3, 1, EASE.out);
  const markX = mix(0, -total / 2 + (mh * MARK_ASPECT) / 2, slide);
  const settle = mix(1.0, 1.025, k(t, T.wordmark[1], 25, EASE.linear));

  return (
    <div style={{ position: "absolute", left: L.W / 2, top: L.H / 2, width: 0, height: 0 }}>
      <div style={{ position: "absolute", transform: `scale(${push})` }}>
        {ruleW > 0.5 ? (
          <div style={{ position: "absolute", left: -ruleW / 2, top: -1.5, width: ruleW, height: 3, background: C.teal, borderRadius: 3,
            boxShadow: "0 0 18px rgba(45,212,191,0.45)" }} />
        ) : null}
        {t < T.say2 + 0.2 ? (
          <Statement t={t} L={L} size={size} tIn={T.say1} tOut={T.unsay1}
            top={{ words: ["CREATORS", "DRIVE"] }} bottom={{ words: ["CULTURE."], accent: "CULTURE." }} />
        ) : null}
        {t > T.say2 - 0.1 ? (
          <Statement t={t} L={L} size={size} tIn={T.say2} tOut={T.unsay2}
            top={{ words: ["PARTNERSHIPS"] }} bottom={{ words: ["WITHOUT", "THE", "NOISE."], glitch: "NOISE." }} />
        ) : null}
      </div>

      {assemble > 0 ? (
        <div style={{ position: "absolute", transform: `scale(${settle})` }}>
          <div style={{ position: "absolute", left: markX, top: 0, transform: "translate(-50%,-50%)" }}>
            <SignalMark size={mh} p={assemble} spread={220} glow={0.5 * assemble} />
          </div>
          <div style={{
            position: "absolute", left: -total / 2 + mh * MARK_ASPECT + gap, top: 0, transform: "translateY(-50%)",
            ...faceStyle("display", S), letterSpacing: "-0.04em", color: C.text,
            clipPath: `inset(-20% ${(1 - wipe) * 100}% -20% 0)`,
            opacity: wipe > 0 ? 1 : 0,
          }}>
            <span style={{ display: "inline-block", transform: `translateX(${(1 - wipe) * -40}px)` }}>Signal</span>
          </div>
          <Url t={t} y={mh / 2 + (P ? 64 : 76)} />
        </div>
      ) : null}
    </div>
  );
};

const Url: React.FC<{ t: number; y: number }> = ({ t, y }) => {
  const text = "withsignal.agency";
  const size = 28;
  const w = measure(text, "label", size, 0.24);
  return (
    <div style={{ position: "absolute", left: -w / 2, top: y, ...faceStyle("label", size), textTransform: "none", color: "#c4ccd4", display: "flex" }}>
      {text.split("").map((ch, i) => {
        const p = k(t, T.url + i * 0.025, T.url + i * 0.025 + 0.6, EASE.out);
        return <span key={i} style={{ opacity: p, filter: p < 0.99 ? `blur(${(1 - p) * 6}px)` : undefined, transform: `translateY(${(1 - p) * 10}px)`, display: "inline-block" }}>{ch}</span>;
      })}
    </div>
  );
};
