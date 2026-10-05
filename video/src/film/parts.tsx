import React from "react";
import { EASE, k } from "./time";
import { FONT } from "./theme";

type Face = keyof typeof FONT;

export const faceStyle = (face: Face, size: number): React.CSSProperties => ({
  fontFamily: FONT[face],
  fontWeight: face === "display" ? 800 : face === "label" ? 700 : 600,
  fontSize: size,
  lineHeight: face === "display" ? 0.86 : 1.1,
  letterSpacing: face === "display" ? "-0.005em" : face === "label" ? "0.24em" : "-0.025em",
  textTransform: face === "label" ? "uppercase" : undefined,
  whiteSpace: "pre",
});

/**
 * A word behind a mask. It rises into view with a short blur (the
 * reference's signature entrance) and leaves the way it came or onward.
 * `from` = which edge it enters from; exits continue in the same direction.
 */
export const MaskWord: React.FC<{
  children: React.ReactNode;
  t: number;
  tIn: number;
  tOut?: number;
  dur?: number;
  durOut?: number;
  from?: "below" | "above";
  blur?: number;
  style?: React.CSSProperties;
}> = ({ children, t, tIn, tOut, dur = 0.85, durOut = 0.45, from = "below", blur = 10, style }) => {
  const p = k(t, tIn, tIn + dur, EASE.out);
  const q = tOut === undefined ? 0 : k(t, tOut, tOut + durOut, EASE.in);
  const sign = from === "below" ? 1 : -1;
  const y = (1 - p) * 105 * sign - q * 105 * sign;
  const b = (1 - p) * blur + q * blur * 0.8;
  return (
    <span style={{ display: "inline-block", overflow: "hidden", padding: "0.12em 0.04em", margin: "-0.12em -0.04em", verticalAlign: "top" }}>
      <span
        style={{
          display: "inline-block",
          transform: `translateY(${y}%)`,
          filter: b > 0.05 ? `blur(${b}px)` : undefined,
          opacity: Math.min(1, p * 1.6) * (1 - q * 0.6),
          ...style,
        }}
      >
        {children}
      </span>
    </span>
  );
};

/** A line of words entering one after another. */
export const Reveal: React.FC<{
  text: string;
  t: number;
  tIn: number;
  tOut?: number;
  stagger?: number;
  face: Face;
  size: number;
  color: string;
  from?: "below" | "above";
  accent?: { word: string; color: string };
  style?: React.CSSProperties;
}> = ({ text, t, tIn, tOut, stagger = 0.07, face, size, color, from, accent, style }) => {
  const words = text.split(" ");
  return (
    <div style={{ ...faceStyle(face, size), color, ...style }}>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <MaskWord t={t} tIn={tIn + i * stagger} tOut={tOut === undefined ? undefined : tOut + i * stagger * 0.6} from={from}
            style={accent && w === accent.word ? { color: accent.color } : undefined}>
            {w}
          </MaskWord>
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </div>
  );
};

/** Absolutely positioned box centred on a world/screen point. */
export const At: React.FC<{ x: number; y: number; children: React.ReactNode; style?: React.CSSProperties; anchor?: "center" | "left" | "right" }> = ({
  x, y, children, style, anchor = "center",
}) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: `translate(${anchor === "center" ? "-50%" : anchor === "right" ? "-100%" : "0"}, -50%)`,
      ...style,
    }}
  >
    {children}
  </div>
);
