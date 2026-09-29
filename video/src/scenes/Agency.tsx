import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { BODY, C } from "../theme";

const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;

// The other side of the product: the team's workspace, three screens fanning in.
export const Agency: React.FC = () => {
  const frame = useCurrentFrame();
  const card = (src: string, i: number) => (
    <div key={src} style={{ position: "absolute", left: 640 + i * 150, top: 150 + i * 120, width: 1000, borderRadius: 22, overflow: "hidden",
      border: `1px solid ${C.line}`, boxShadow: "0 40px 120px rgba(0,0,0,0.6)",
      opacity: interpolate(frame, [10 + i * 16, 28 + i * 16], [0, 1], ease),
      translate: interpolate(frame, [10 + i * 16, 40 + i * 16], ["120px 40px", "0px 0px"], ease) }}>
      <Img src={staticFile(`shots/${src}.jpg`)} style={{ width: 1000, height: 625, display: "block" }} />
    </div>
  );
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ position: "absolute", left: 120, top: 0, bottom: 0, width: 470, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 22, letterSpacing: "0.16em", textTransform: "uppercase", color: C.lime,
          opacity: interpolate(frame, [4, 18], [0, 1], ease) }}>For the Signal team</div>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 66, lineHeight: 1.06, letterSpacing: "-0.035em", color: C.text, marginTop: 22,
          opacity: interpolate(frame, [8, 24], [0, 1], ease), translate: interpolate(frame, [8, 28], ["0px 26px", "0px 0px"], ease) }}>
          And an agency behind you.
        </div>
        <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 28, lineHeight: 1.45, color: C.dim, marginTop: 26,
          opacity: interpolate(frame, [14, 30], [0, 1], ease) }}>
          Every campaign, creator and payout, in one workspace.
        </div>
      </div>
      {card("a-roster", 0)}
      {card("a-campaigns", 1)}
      {card("a-overview", 2)}
    </AbsoluteFill>
  );
};
