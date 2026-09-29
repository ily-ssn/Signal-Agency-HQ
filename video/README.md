# Signal launch video

A ~39-second desktop (1920×1080) launch video, built with [Remotion](https://www.remotion.dev) from screenshots of the real app.

## What's in it

1. **Hook:** "Brand deals don't belong in your DMs."
2. **Brand:** the Signal mark, with "Every brand deal, in one place."
3. **Six features, one real screen each:** Home, Opportunities, "I'm interested", the deal card, Calendar, Money and the Media kit. Each has a caption, a slow zoom and a lime ring on the part that matters.
4. **The agency side:** Roster, Campaigns and Overview.
5. **End card:** "Join as a creator", withsignal.agency.

All names, brands and figures on screen are **example data** (Ada Creator, Glow Co, Lumen Skin and so on). No real creators or clients appear.

## Run it

```bash
cd video
npm i
npm run dev                  # open Remotion Studio to preview and edit
npx remotion render SignalLaunch out/signal-launch-desktop.mp4
```

## Change it

- **Timing and order:** `src/SignalLaunch.tsx`. Each scene is a `<TransitionSeries.Sequence>` with its own `durationInFrames` (30 fps).
- **Captions:** the `eyebrow`, `title` and `sub` props on each `<Feature>`.
- **Where each scene zooms:** `focus={[x, y, w, h]}` in the screenshot's CSS pixels (1600×1000).
- **Screens:** `public/shots/*.jpg`. Replace one with a new capture of the same size, 3200×2000 (2×).
- **Music:** none is included. Add a licensed track with `<Audio src={staticFile('music.mp3')} />` in `SignalLaunch`.

Fonts (Syne and Montserrat, both under the SIL Open Font License) are bundled in `public/fonts`, so the video renders offline.

Remotion is free for individuals and companies of up to 3 people. Larger companies need a licence: https://www.remotion.pro/license
