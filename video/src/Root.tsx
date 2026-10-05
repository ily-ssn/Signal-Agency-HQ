import "./index.css";
import { Composition, Folder } from "remotion";
import { SignalLaunch, LAUNCH_FRAMES } from "./SignalLaunch";
import { Hook } from "./scenes/Hook";
import { Logo } from "./scenes/Logo";
import { Agency } from "./scenes/Agency";
import { EndCard } from "./scenes/EndCard";
import { SignalFilm } from "./film/SignalFilm";
import { DURATION } from "./film/timeline";

// The brand film is authored in seconds (film/timeline.ts), so the frame
// rate is a single number here: 60 for the master, smoother camera moves.
const FILM_FPS = 60;

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Brand-film">
      <Composition id="SignalFilm" component={SignalFilm} durationInFrames={DURATION * FILM_FPS} fps={FILM_FPS} width={1920} height={1080} defaultProps={{ sound: true }} />
      <Composition id="SignalFilmVertical" component={SignalFilm} durationInFrames={DURATION * FILM_FPS} fps={FILM_FPS} width={1080} height={1920} defaultProps={{ sound: true }} />
    </Folder>
    <Composition id="SignalLaunch" component={SignalLaunch} durationInFrames={LAUNCH_FRAMES} fps={30} width={1920} height={1080} />
    <Folder name="Scenes">
      <Composition id="Hook" component={Hook} durationInFrames={105} fps={30} width={1920} height={1080} />
      <Composition id="Logo" component={Logo} durationInFrames={80} fps={30} width={1920} height={1080} />
      <Composition id="Agency" component={Agency} durationInFrames={160} fps={30} width={1920} height={1080} />
      <Composition id="EndCard" component={EndCard} durationInFrames={120} fps={30} width={1920} height={1080} />
    </Folder>
  </>
);
