import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C } from "./theme";

// Paper to begin (the problem, in daylight), ink once Signal arrives. The
// change happens through an iris that opens from the exact point where the
// two lines meet, so the ground itself is part of the story.
export const Ground: React.FC<{ iris: number; cx: number; cy: number }> = ({ iris, cx, cy }) => (
  <AbsoluteFill>
    <AbsoluteFill style={{ background: `radial-gradient(120% 95% at 50% 45%, ${C.paper} 35%, ${C.paperEdge} 100%)` }} />
    {iris > 0 ? (
      <AbsoluteFill
        style={{
          clipPath: `circle(${iris}px at ${cx}px ${cy}px)`,
          background: `radial-gradient(85% 75% at 50% 50%, ${C.inkLift} 0%, ${C.ink} 70%)`,
        }}
      />
    ) : null}
  </AbsoluteFill>
);

/** Fine film grain: keeps big flat areas from banding and feeling digital. */
export const Grain: React.FC<{ opacity: number }> = ({ opacity }) => {
  const frame = useCurrentFrame();
  const seed = Math.floor(frame / 2) % 24;
  return (
    <AbsoluteFill style={{ opacity, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <svg width="100%" height="100%">
        <filter id={`g${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={seed} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};
