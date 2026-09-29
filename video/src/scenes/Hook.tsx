import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { C, DISPLAY } from "../theme";

const LINES = ["Brand deals", "don’t belong", "in your DMs."];

// Opening line: the problem, one line at a time, then the last word lands in lime.
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, justifyContent: "center", paddingLeft: 180 }}>
      {LINES.map((line, i) => (
        <div key={line} style={{ overflow: "hidden", height: 170 }}>
          <div
            style={{
              fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: "170px", letterSpacing: "-0.04em",
              color: i === 2 ? C.lime : C.text,
              translate: interpolate(frame, [8 + i * 12, 30 + i * 12], ["0px 170px", "0px 0px"], {
                extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1),
              }),
            }}
          >
            {line}
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
