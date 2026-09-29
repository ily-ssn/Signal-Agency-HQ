import "./index.css";
import { Composition, Folder } from "remotion";
import { SignalLaunch, LAUNCH_FRAMES } from "./SignalLaunch";
import { Hook } from "./scenes/Hook";
import { Logo } from "./scenes/Logo";
import { Agency } from "./scenes/Agency";
import { EndCard } from "./scenes/EndCard";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="SignalLaunch" component={SignalLaunch} durationInFrames={LAUNCH_FRAMES} fps={30} width={1920} height={1080} />
    <Folder name="Scenes">
      <Composition id="Hook" component={Hook} durationInFrames={105} fps={30} width={1920} height={1080} />
      <Composition id="Logo" component={Logo} durationInFrames={80} fps={30} width={1920} height={1080} />
      <Composition id="Agency" component={Agency} durationInFrames={160} fps={30} width={1920} height={1080} />
      <Composition id="EndCard" component={EndCard} durationInFrames={120} fps={30} width={1920} height={1080} />
    </Folder>
  </>
);
