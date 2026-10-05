import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Grain, Ground } from "./Ground";
import { useLayout } from "./layout";
import { Overlay } from "./Overlay";
import { Payoff } from "./Payoff";
import { C } from "./theme";
import { EASE, k } from "./time";
import { T } from "./timeline";
import { World } from "./World";

// Signal — brand film. 25s. One continuous piece in four beats:
//   1  The problem   brands and creators, apart
//   2  Signal        the two halves of the mark, joined
//   3  The work      six stages, carried along one line
//   4  The payoff    creators drive culture; partnerships without the noise
// Landscape and portrait are the same component; see layout.ts.

export const SignalFilm: React.FC<{ sound?: boolean }> = ({ sound = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const L = useLayout();

  const diag = Math.hypot(L.W, L.H) / 2 + 40;
  const irisR = diag * k(t, T.iris[0], T.iris[1], EASE.inOut);

  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Ground iris={irisR} cx={L.W / 2} cy={L.H / 2} />
      <World t={t} L={L} irisR={irisR} />
      <Overlay t={t} L={L} />
      <Payoff t={t} L={L} />
      <Grain opacity={irisR > diag * 0.5 ? 0.07 : 0.1} />
      {sound ? <Audio src={staticFile("audio/signal-film.wav")} /> : null}
    </AbsoluteFill>
  );
};
