import React from "react";
import { interpolateColors, useVideoConfig } from "remotion";
import { Layout } from "./layout";
import { SignalMark } from "./Mark";
import { faceStyle, MaskWord, Reveal } from "./parts";
import { StageCard, STAGES } from "./StageCard";
import { C, measure } from "./theme";
import { EASE, k, keys, mix, speedBlur } from "./time";
import { arrive, T } from "./timeline";

// Beats 1–3 happen in ONE space. BRANDS, CREATORS, the line between them,
// the Signal mark and the six stages are all placed in world coordinates,
// and only the camera moves. That is what lets the problem become the
// connection, and the connection become the work, without a single cut.

const lerpColor = (p: number, a: string, b: string) => interpolateColors(p, [0, 1], [a, b]);

export const camera = (t: number, L: Layout, puckS: (t: number) => number) => {
  const tilt = k(t, T.tilt[0], T.tilt[1], EASE.inOut);
  const pull = k(t, T.pullBack[0], T.pullBack[1], EASE.inOut);
  const gather = k(t, T.collapse[0], T.flatten[1], EASE.inOut);
  const RX = L.portrait ? 32 : 38;
  const RZ = L.portrait ? 9 : -10;
  const close = L.portrait ? 0.92 : 1.22;
  const wide = L.portrait ? 0.5 : 0.44;
  const scale = keys(t, [
    [0, 1.035], [3.5, 1], [5.6, 1], [9.0, 1.05], [T.tilt[1], close], [T.pullBack[0], close],
    [T.pullBack[1], wide], [T.collapse[0], wide], [T.flatten[1], 1],
  ]);
  const rx = keys(t, [[T.tilt[0], 0], [T.tilt[1], RX], [T.pullBack[0], RX], [T.pullBack[1], RX - 8], [T.flatten[0], RX - 8], [T.flatten[1], 0]]);
  const rz = keys(t, [[T.tilt[0], 0], [T.tilt[1], RZ], [T.pullBack[0], RZ], [T.pullBack[1], RZ * 0.6], [T.flatten[0], RZ * 0.6], [T.flatten[1], 0]]);
  const n0 = -(L.portrait ? L.card.w : L.card.h) / 2 - 56; // stage cards sit to one side of the line
  // The camera follows the Signal puck, a beat behind it, like an operator would.
  // …and leads it slightly while it works, so what's next is in frame.
  const lead = L.spacing * 0.3 * k(t, arrive(0) - 0.6, arrive(0), EASE.inOut) * (1 - k(t, T.toCreators[0], T.toCreators[1], EASE.inOut));
  const followS = mix(0, puckS(t - 0.12) + lead, tilt) * (1 - pull);
  const fs = followS * (1 - gather);
  const fn = (n0 * 0.5 * tilt * (1 - pull) + n0 * 0.42 * pull) * (1 - gather);
  return { scale, rx, rz, focus: L.along(fs, fn), n0, tilt, pull, gather };
};

export const World: React.FC<{ t: number; L: Layout; irisR: number }> = ({ t, L, irisR }) => {
  const { fps } = useVideoConfig();
  const P = L.portrait;
  const fs = L.fs;

  // ── The two sides ─────────────────────────────────────────────────────
  // Their centre, as a distance along the line, at every moment.
  const half = (w: number) => (P ? fs * 0.43 : w / 2);
  const sideS = (sign: -1 | 1, tt: number) => {
    const rest = sign < 0 ? (P ? L.brandsC.y : L.brandsC.x) : P ? L.creatorsC.y : L.creatorsC.x;
    const w = sign < 0 ? L.brandsW : L.creatorsW;
    const conv = k(tt, T.converge[0], T.converge[1], EASE.inOut) * (P ? 60 : 70);
    const spread = k(tt, T.spread[0], T.spread[1], EASE.inOut);
    const out = sign * (L.endInner + half(w));
    const gathered = sign * (half(w) + 30);
    const s = mix(rest - sign * conv, out, spread);
    return mix(s, gathered, k(tt, T.collapse[0], T.collapse[1], EASE.inOut));
  };
  const nodeS = (sign: -1 | 1, tt: number) => {
    const w = sign < 0 ? L.brandsW : L.creatorsW;
    return sideS(sign, tt) - sign * (half(w) + (P ? 70 : 48));
  };

  // ── The Signal puck: where Signal is along the line ───────────────────
  const puckS = (tt: number) => {
    const startA = nodeS(-1, tt);
    if (tt < T.spread[0]) return 0;
    if (tt < arrive(0) - T.move) return mix(0, startA, k(tt, T.spread[0], T.spread[1], EASE.inOut));
    for (let i = 0; i < STAGES.length; i++) {
      const from = i === 0 ? startA : L.stageS(i - 1);
      if (tt < arrive(i)) return mix(from, L.stageS(i), k(tt, arrive(i) - T.move, arrive(i), EASE.inOut));
      if (i < STAGES.length - 1 && tt < arrive(i + 1) - T.move) return L.stageS(i);
    }
    const atB = mix(L.stageS(5), nodeS(1, tt), k(tt, T.toCreators[0], T.toCreators[1], EASE.inOut));
    return mix(atB, 0, k(tt, T.collapse[0], T.collapse[1], EASE.inOut));
  };

  const cam = camera(t, L, puckS);
  const vanish = 1 - k(t, T.vanish[0], T.vanish[1], EASE.in);
  if (vanish <= 0) return null;

  // Colour turns from ink-on-paper to light-on-ink as the iris passes.
  const dark = (x: number, y: number) => (t > T.iris[1] ? 1 : k(irisR, Math.hypot(x, y) - 140, Math.hypot(x, y) + 140, EASE.linear));

  // ── Beat 1 sentences ──────────────────────────────────────────────────
  const space = measure(" ", "display", fs);
  const l1 = P
    ? { key: { x: -L.W / 2 + L.M, y: -330 }, rest: { x: -L.W / 2 + L.M, y: -330 + fs * 0.9 } }
    : { key: { x: -L.W / 2 + L.M, y: -100 }, rest: { x: -L.W / 2 + L.M + measure("Brands", "display", fs) + space, y: -100 } };
  const line2W = measure("Creators need opportunities.", "display", fs);
  const l2 = P
    ? { key: { x: L.W / 2 - L.M - measure("Creators", "display", fs), y: 120 }, rest: { x: L.W / 2 - L.M - measure("need opportunities.", "display", fs), y: 120 + fs * 0.9 } }
    : { key: { x: L.W / 2 - L.M - line2W, y: 72 }, rest: { x: L.W / 2 - L.M - line2W + measure("Creators", "display", fs) + space, y: 72 } };

  const travel = (tt: number) => k(tt, T.travel[0], T.travel[1], EASE.inOut);
  const keyPos = (sign: -1 | 1, tt: number) => {
    const from = sign < 0 ? l1.key : l2.key;
    const w = sign < 0 ? L.brandsW : L.creatorsW;
    const s = sideS(sign, tt);
    const target = P ? { x: -w / 2, y: s } : { x: s - w / 2, y: 0 };
    const p = travel(tt);
    return { x: mix(from.x, target.x, p), y: mix(from.y, target.y, p) };
  };

  const Side: React.FC<{ sign: -1 | 1; lower: string; upper: string; tIn: number }> = ({ sign, lower, upper, tIn }) => {
    const pos = keyPos(sign, t);
    const blur = speedBlur((tt) => keyPos(sign, tt).x + keyPos(sign, tt).y, t, fps, 0.05, 10);
    const roll = k(t, T.roll[0], T.roll[1], EASE.snap);
    const w = measure(upper, "display", fs);
    const d = dark(pos.x + w / 2, pos.y);
    // BRANDS recedes once the work moves away from it (it would sit under
    // the caption), and returns when the camera pulls back to show it all.
    const recede = sign < 0 ? 0.72 * k(t, arrive(0) - 0.65, arrive(0) - 0.1) * (1 - k(t, T.pullBack[0], T.pullBack[0] + 0.7)) : 0;
    const fade = (1 - recede) * (1 - k(t, T.collapse[0] + 0.2, T.collapse[1] - 0.1, EASE.in));
    const color = lerpColor(d, C.inkText, C.text);
    return (
      <div style={{ position: "absolute", left: pos.x, top: pos.y, transform: "translateY(-50%)", opacity: fade, filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
        <div style={{ ...faceStyle("display", fs), color, position: "relative" }}>
          <MaskWord t={t} tIn={tIn}>
            {/* The roll has its own mask, as wide as the wider word, so
                neither spelling peeks out before or after its turn. */}
            <span style={{ display: "inline-block", position: "relative", width: Math.max(w, measure(lower, "display", fs)),
              overflow: "hidden", padding: "0.12em 0", margin: "-0.12em 0", verticalAlign: "top" }}>
              <span style={{ display: "inline-block", transform: `translateY(${-roll * 135}%)` }}>{lower}</span>
              <span style={{ position: "absolute", left: 0, top: "0.12em", transform: `translateY(${(1 - roll) * 135}%)` }}>{upper}</span>
            </span>
          </MaskWord>
        </div>
      </div>
    );
  };

  const restWords = (text: string, pos: { x: number; y: number }, tIn: number, accent: string) => (
    <div style={{ position: "absolute", left: pos.x, top: pos.y, transform: "translateY(-50%)" }}>
      <Reveal text={text} t={t} tIn={tIn} tOut={T.restOut} face="display" size={fs} color={C.inkText} accent={{ word: accent, color: C.tealDeep }} />
    </div>
  );

  // ── The line ──────────────────────────────────────────────────────────
  const A = nodeS(-1, t);
  const B = nodeS(1, t);
  const reach = k(t, T.reach[0], T.reach[1], EASE.out);
  const markGap = L.markSize * 0.62;
  const gap = t < T.close[0]
    ? 64
    : t < T.gapOpen[0]
      ? mix(64, 12, k(t, T.close[0], T.close[1], EASE.snap))
      : mix(mix(12, markGap, k(t, T.gapOpen[0], T.gapOpen[1], EASE.inOut)), 0, k(t, T.spread[0], T.spread[1], EASE.inOut));
  const leftEnd = t < T.close[0] ? mix(A, -gap, reach) : -gap;
  const rightEnd = t < T.close[0] ? mix(B, gap, reach) : gap;
  const lit = k(t, T.lit[0], T.lit[1], EASE.inOut);
  const toTrail = k(t, T.spread[0], T.spread[0] + 0.6, EASE.inOut);
  const pS = puckS(t);
  // Turquoise coverage: from the centre outwards in Beat 2, then a trail
  // behind Signal as it works through the stages in Beat 3.
  const litLo = mix(mix(0, A, lit), A, toTrail);
  const litHi = mix(mix(0, B, lit), pS, toTrail);
  const thick = P ? 3 : 2.5;
  const baseColor = lerpColor(k(irisR, 200, 700, EASE.linear), "rgba(13,24,29,0.85)", "rgba(243,245,247,0.2)");

  const seg = (s0: number, s1: number, color: string, key: string, glow = false) => {
    const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
    if (hi - lo < 0.5) return null;
    const p0 = L.along(lo), len = hi - lo;
    return (
      <div key={key} style={{
        position: "absolute", left: p0.x, top: p0.y,
        width: P ? thick : len, height: P ? len : thick,
        transform: P ? `translateX(-50%)` : `translateY(-50%)`,
        background: color, borderRadius: thick,
        boxShadow: glow ? `0 0 14px rgba(45,212,191,0.55)` : undefined,
      }} />
    );
  };
  const clip = (lo: number, hi: number, a: number, b: number) => [Math.max(lo, a), Math.min(hi, b)] as const;
  const L1 = clip(A, -gap, A, leftEnd), R1 = clip(gap, B, rightEnd, B);
  const lineOpacity = k(t, T.nodes, T.nodes + 0.2) * (1 - k(t, T.collapse[0], T.collapse[1] - 0.2, EASE.in));

  const node = (sign: -1 | 1) => {
    const s = sign < 0 ? A : B;
    const p = L.along(s);
    const inP = k(t, T.nodes, T.nodes + 0.45, EASE.lock);
    const on = sign < 0 ? lit : lit; // both light with the line
    const reached = sign > 0 ? k(t, T.toCreators[1] - 0.15, T.toCreators[1] + 0.2) : 0;
    const d = dark(p.x, p.y);
    const ring = lerpColor(d, C.inkText, C.text);
    return (
      <div key={`n${sign}`} style={{
        position: "absolute", left: p.x, top: p.y, width: 18, height: 18, borderRadius: 99,
        transform: `translate(-50%,-50%) scale(${inP * (1 + reached * 0.4)})`,
        boxShadow: `inset 0 0 0 3px ${lerpColor(on, ring, C.teal)}`,
        background: reached > 0 ? `rgba(45,212,191,${reached})` : d > 0.5 ? C.ink : C.paper,
      }} />
    );
  };

  // Beat 2 pulses: information travelling both ways through Signal.
  const pulses = T.pulses.map(([t0, t1, kind]) => {
    const p = k(t, t0, t1, EASE.inOut);
    if (p <= 0 || p >= 1) return null;
    const [s0, s1] = kind === "in-a" ? [A, -gap] : kind === "out-b" ? [gap, B] : kind === "in-b" ? [B, gap] : [-gap, A];
    const pos = L.along(mix(s0, s1, p));
    return <div key={kind} style={{ position: "absolute", left: pos.x, top: pos.y, width: 12, height: 12, borderRadius: 99,
      transform: "translate(-50%,-50%)", background: "#e6fffb", boxShadow: "0 0 0 4px rgba(45,212,191,0.35), 0 0 28px 6px rgba(45,212,191,0.6)" }} />;
  });
  const arrivals = T.pulses.filter(([, , kind]) => kind.startsWith("in")).map(([, t1]) => t1);
  const flash = Math.max(0, ...arrivals.map((t1) => 1 - Math.min(1, Math.abs(t - t1) / 0.35)));

  // ── Signal: dot → mark → puck ─────────────────────────────────────────
  const dotIn = k(t, T.dot, T.dot + 0.4, EASE.lock) * (1 - k(t, T.leaves[0] + 0.15, T.leaves[0] + 0.5, EASE.in));
  const assemble = k(t, T.leaves[0], T.leaves[1], EASE.lock);
  const toPuck = k(t, T.spread[0], T.spread[1], EASE.inOut);
  const markH = mix(L.markSize, 58, toPuck);
  const disc = k(t, T.spread[0] + 0.35, T.spread[1], EASE.out);
  const puckPos = L.along(pS);
  const working = STAGES.some((_, i) => t > arrive(i) - 0.05 && t < arrive(i) + 0.45);

  // ── Stage cards ───────────────────────────────────────────────────────
  const gather = k(t, T.collapse[0], T.collapse[1], EASE.inOut);
  const flat = k(t, T.flatten[0], T.flatten[1], EASE.inOut);
  const cards = STAGES.map((_, i) => {
    const rise = k(t, T.cardsIn + i * 0.09, T.cardsIn + i * 0.09 + 0.9, EASE.out);
    if (rise <= 0) return null;
    const a = k(t, arrive(i) - 0.12, arrive(i) + T.perStage * 0.9, EASE.linear);
    const s = mix(L.stageS(i), (i - 2.5) * 12, gather);
    const n = mix(cam.n0, 0, flat) + (i - 2.5) * -10 * gather;
    const p = L.along(s, n);
    return (
      <div key={i} style={{
        position: "absolute", left: p.x, top: p.y,
        transform: `translate(-50%,-50%) translateZ(${(1 - rise) * -260 + gather * i * 6}px) scale(${mix(0.82, 1, rise)})`,
        opacity: rise, filter: rise < 0.98 ? `blur(${(1 - rise) * 8}px)` : undefined,
      }}>
        <StageCard i={i} a={a} w={L.card.w} h={L.card.h} />
      </div>
    );
  });

  const plane = cam.tilt * (1 - k(t, T.collapse[0], T.collapse[1]));

  return (
    <div style={{ position: "absolute", inset: 0, perspective: 1700, perspectiveOrigin: "50% 50%", overflow: "hidden" }}>
      <div style={{
        position: "absolute", left: L.W / 2, top: L.H / 2, width: 0, height: 0,
        transformStyle: "preserve-3d",
        transform: `scale(${cam.scale * vanish}) rotateX(${cam.rx}deg) rotateZ(${cam.rz}deg) translate(${-cam.focus.x}px, ${-cam.focus.y}px)`,
      }}>
        {plane > 0 ? (
          <div style={{
            position: "absolute", left: -4000, top: -3000, width: 8000, height: 6000, opacity: plane,
            backgroundImage: "radial-gradient(circle, rgba(243,245,247,0.11) 1.6px, transparent 2px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(closest-side, black 30%, transparent)",
          }} />
        ) : null}

        {t < T.restOut + 1 ? restWords("need creators.", l1.rest, T.line1In + 0.09, "creators.") : null}
        {t < T.restOut + 1 ? restWords("need opportunities.", l2.rest, T.line2In + 0.09, "opportunities.") : null}
        <Side sign={-1} lower="Brands" upper="BRANDS" tIn={T.line1In} />
        <Side sign={1} lower="Creators" upper="CREATORS" tIn={T.line2In} />

        <div style={{ opacity: lineOpacity }}>
          {seg(L1[0], L1[1], baseColor, "l")}
          {seg(R1[0], R1[1], baseColor, "r")}
          {seg(Math.max(litLo, L1[0]), Math.min(litHi, L1[1]), C.teal, "lt", toTrail > 0)}
          {seg(Math.max(litLo, R1[0]), Math.min(litHi, R1[1]), C.teal, "rt", toTrail > 0)}
          {node(-1)}
          {node(1)}
        </div>
        {pulses}
        {cards}

        {dotIn > 0 ? (
          <div style={{ position: "absolute", left: 0, top: 0, width: 20, height: 20, borderRadius: 99, background: C.teal,
            transform: `translate(-50%,-50%) scale(${dotIn})`, boxShadow: `0 0 24px rgba(45,212,191,${0.6 * lit})` }} />
        ) : null}
        {assemble > 0 ? (
          <div style={{ position: "absolute", left: puckPos.x, top: puckPos.y, transform: `translate(-50%,-50%) scale(${1 - gather * 0.25})` }}>
            {disc > 0 ? (
              <div style={{
                position: "absolute", left: "50%", top: "50%", width: 112, height: 112, borderRadius: 99,
                transform: `translate(-50%,-50%) scale(${mix(0.4, 1, disc) * (working ? 1.06 : 1)})`, opacity: disc,
                background: C.ink, boxShadow: `inset 0 0 0 2px rgba(45,212,191,0.7), 0 0 ${working ? 46 : 28}px rgba(45,212,191,${working ? 0.55 : 0.35})`,
              }} />
            ) : null}
            <SignalMark size={markH} p={assemble} spread={P ? 300 : 340} vertical={P} glow={(0.55 + flash * 0.6) * (1 - toPuck)} />
          </div>
        ) : null}
      </div>
    </div>
  );
};
