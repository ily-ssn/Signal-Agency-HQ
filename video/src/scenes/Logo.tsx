import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { BODY, C, DISPLAY } from "../theme";

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

export const Logo: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, alignItems: "center", justifyContent: "center", gap: 36 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
        <Img src={staticFile("signal-mark.webp")}
          style={{ width: 240, height: "auto", opacity: interpolate(frame, [0, 14], [0, 1], ease), scale: interpolate(frame, [0, 24], [0.7, 1], { ...ease, output: "perceptual-scale" } as never) }} />
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 170, letterSpacing: "-0.04em", color: C.text,
          opacity: interpolate(frame, [8, 22], [0, 1], ease), translate: interpolate(frame, [8, 30], ["-30px 0px", "0px 0px"], ease) }}>
          Signal
        </div>
      </div>
      <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 46, color: C.dim,
        opacity: interpolate(frame, [24, 40], [0, 1], ease), translate: interpolate(frame, [24, 44], ["0px 20px", "0px 0px"], ease) }}>
        Every brand deal, in one place.
      </div>
    </AbsoluteFill>
  );
};
