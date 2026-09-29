import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BODY, C } from "../theme";

// Screenshots are the real app at 1600×1000 CSS px (captured at 2×).
const SRC_W = 1600;
// The browser window on screen.
const WIN = { left: 600, top: 143, width: 1200, bar: 44 };
const S = WIN.width / SRC_W;
const VIEW_H = 1000 * S;

export type FeatureProps = {
  shot: string;           // file in public/shots
  url: string;            // path shown in the address bar
  eyebrow: string;
  title: string;
  sub: string;
  /** Area to zoom to and ring, in the screenshot's CSS px: [x, y, w, h]. */
  focus: [number, number, number, number];
  zoom?: number;
  /** Optional click, in the screenshot's CSS px. */
  click?: [number, number];
};

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

export const Feature: React.FC<FeatureProps> = ({ shot, url, eyebrow, title, sub, focus, zoom = 1.22, click }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const [fx, fy, fw, fh] = focus;
  const cx = (fx + fw / 2) * S;
  const cy = (fy + fh / 2) * S;

  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {/* Caption */}
      <div style={{ position: "absolute", left: 120, top: 0, bottom: 0, width: 420, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 22, letterSpacing: "0.16em", textTransform: "uppercase", color: C.lime,
          opacity: interpolate(frame, [4, 18], [0, 1], ease), translate: interpolate(frame, [4, 22], ["0px 16px", "0px 0px"], ease) }}>
          {eyebrow}
        </div>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 66, lineHeight: 1.06, letterSpacing: "-0.035em", color: C.text, marginTop: 22,
          opacity: interpolate(frame, [8, 24], [0, 1], ease), translate: interpolate(frame, [8, 28], ["0px 26px", "0px 0px"], ease) }}>
          {title}
        </div>
        <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 28, lineHeight: 1.45, color: C.dim, marginTop: 26,
          opacity: interpolate(frame, [14, 30], [0, 1], ease), translate: interpolate(frame, [14, 34], ["0px 20px", "0px 0px"], ease) }}>
          {sub}
        </div>
      </div>

      {/* Browser window */}
      <div style={{ position: "absolute", left: WIN.left, top: WIN.top, width: WIN.width, borderRadius: 24, overflow: "hidden",
        border: `1px solid ${C.line}`, background: C.surface, boxShadow: "0 40px 120px rgba(0,0,0,0.55)" }}>
        <div style={{ height: WIN.bar, display: "flex", alignItems: "center", gap: 8, padding: "0 18px", borderBottom: `1px solid ${C.line}` }}>
          {[0, 1, 2].map(i => <span key={i} style={{ width: 11, height: 11, borderRadius: 99, background: "rgba(255,255,255,0.16)" }} />)}
          <div style={{ marginLeft: 18, flex: 1, maxWidth: 520, height: 26, borderRadius: 99, background: "rgba(255,255,255,0.06)",
            display: "flex", alignItems: "center", padding: "0 14px", fontFamily: BODY, fontSize: 14, color: C.faint }}>
            withsignal.agency{url}
          </div>
        </div>
        <div style={{ position: "relative", height: VIEW_H, overflow: "hidden" }}>
          <div style={{ position: "absolute", inset: 0, transformOrigin: `${cx}px ${cy}px`,
            scale: interpolate(frame, [18, durationInFrames - 6], [1, zoom], { ...ease, easing: Easing.bezier(0.45, 0, 0.2, 1) }) }}>
            <Img src={staticFile(`shots/${shot}.jpg`)} style={{ width: WIN.width, height: VIEW_H, display: "block" }} />
            {/* The ring: lime is the signal — here, "look at this". */}
            <div style={{ position: "absolute", left: fx * S - 10, top: fy * S - 10, width: fw * S + 20, height: fh * S + 20,
              borderRadius: 20, border: `3px solid ${C.lime}`,
              opacity: interpolate(frame, [30, 44], [0, 1], ease),
              scale: interpolate(frame, [30, 48], [1.04, 1], ease) }} />
            {click && (
              <>
                {/* A tap: a ring spreads from where the finger lands. */}
                <div style={{ position: "absolute", left: click[0] * S - 60, top: click[1] * S - 60, width: 120, height: 120, borderRadius: 999,
                  border: `3px solid ${C.lime}`,
                  opacity: interpolate(frame, [62, 70, 88], [0, 0.9, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                  scale: interpolate(frame, [62, 88], [0.2, 1.3], ease) }} />
                <svg width="34" height="40" viewBox="0 0 24 28" style={{ position: "absolute",
                  left: interpolate(frame, [26, 58], [click[0] * S + 260, click[0] * S - 4], ease),
                  top: interpolate(frame, [26, 58], [click[1] * S + 190, click[1] * S - 4], ease),
                  scale: interpolate(frame, [58, 62, 68], [1, 0.82, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                  opacity: interpolate(frame, [22, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
                  <path d="M2 2 L2 22 L7.5 17 L11 25 L14.5 23.5 L11 16 L18.5 16 Z" fill="#fff" stroke="#0a0a0a" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </>
            )}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
