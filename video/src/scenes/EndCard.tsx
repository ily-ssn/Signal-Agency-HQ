import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { BODY, C, DISPLAY } from "../theme";

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

export const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26, opacity: interpolate(frame, [0, 16], [0, 1], ease) }}>
        <Img src={staticFile("signal-mark.webp")} style={{ width: 150, height: "auto" }} />
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, letterSpacing: "-0.04em", color: C.text }}>Signal</div>
      </div>
      <div style={{ marginTop: 56, display: "flex", alignItems: "center", gap: 22,
        opacity: interpolate(frame, [14, 30], [0, 1], ease), translate: interpolate(frame, [14, 34], ["0px 24px", "0px 0px"], ease) }}>
        {/* The one white action — the call to action, as in the product. */}
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 34, color: C.ink, background: C.text, borderRadius: 999, padding: "22px 44px" }}>
          Join as a creator →
        </div>
        <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 34, color: C.dim }}>withsignal.agency</div>
      </div>
    </AbsoluteFill>
  );
};
