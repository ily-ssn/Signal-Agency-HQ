import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Hook } from "./scenes/Hook";
import { Logo } from "./scenes/Logo";
import { Feature } from "./scenes/Feature";
import { Agency } from "./scenes/Agency";
import { EndCard } from "./scenes/EndCard";
import { T } from "./theme";

// Signal launch video, desktop (16:9). ~39s.
// Hook (the problem) → the brand → six features, each one screen of the real
// app → the agency side → the call to action. Example data only.
export const SignalLaunch: React.FC = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence name="Hook" durationInFrames={105}>
      <Hook />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Logo" durationInFrames={80}>
      <Logo />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Home" durationInFrames={125}>
      <Feature shot="c-home" url="/dashboard" eyebrow="Home" title="Your day, at a glance."
        sub="The one thing that needs you comes first — then everything due today." focus={[370, 168, 1112, 240]} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Opportunities" durationInFrames={115}>
      <Feature shot="c-opps" url="/dashboard/opportunities" eyebrow="Opportunities" title="Brands, matched to you."
        sub="Campaigns picked for your profile, the moment they open." focus={[362, 330, 1120, 460]} zoom={1.12} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Interested" durationInFrames={135}>
      <Feature shot="c-opp" url="/dashboard/opportunities/glass-skin-launch" eyebrow="One tap" title="Say yes, or pass."
        sub="Tap I’m interested and Signal takes it from there." focus={[362, 150, 1125, 210]} click={[475, 295]} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Deal card" durationInFrames={135}>
      <Feature shot="c-deal" url="/dashboard/proposals" eyebrow="Proposals" title="Every deal on one card."
        sub="Pay, dates and usage in plain sight. Accept, counter or decline." focus={[930, 205, 555, 770]} zoom={1.15} click={[1037, 880]} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Calendar" durationInFrames={105}>
      <Feature shot="c-cal" url="/dashboard/schedule" eyebrow="Calendar" title="Never miss a deadline."
        sub="Content due, go-live days and bookings, in one calendar." focus={[335, 95, 1180, 770]} zoom={1.08} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Money" durationInFrames={115}>
      <Feature shot="c-money" url="/dashboard/money" eyebrow="Money" title="Know when you’re paid."
        sub="What you’re owed, what’s pending and Signal’s cut — no surprises." focus={[366, 173, 1117, 246]} zoom={1.2} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Media kit" durationInFrames={115}>
      <Feature shot="c-kit" url="/dashboard/media-kit" eyebrow="Media kit" title="Your kit. Your link."
        sub="A media kit brands actually read, with your own link to share." focus={[362, 168, 370, 520]} zoom={1.25} />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="Agency" durationInFrames={160}>
      <Agency />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
    <TransitionSeries.Sequence name="End card" durationInFrames={120}>
      <EndCard />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);

// 105+80+125+115+135+135+105+115+115+160+120 − 10 transitions × T
export const LAUNCH_FRAMES = 1310 - 10 * T;
