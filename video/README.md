# Signal brand film (`SignalFilm`)

A 25-second motion-graphics film, 60 fps, in 16:9 (`SignalFilm`, 1920×1080) and 9:16 (`SignalFilmVertical`, 1080×1920). It has one idea: **Signal connects brands and creators, and manages what happens between them.**

It plays as one continuous shot in four beats. Nothing cuts; every element becomes the next one.

1. **The problem (0–5s), on paper.** "Brands need creators." / "Creators need opportunities." The nouns roll into BRANDS and CREATORS and take opposite sides. A line reaches out from each side and stops short of the other.
2. **Signal (5–9s).** A dot lands in the gap, and the ground opens from it into ink. The two halves of the Signal mark arrive, one from each side, and lock together. Pulses travel both ways through it. "One agency. Both sides of the deal." (from withsignal.agency).
3. **The work (9–18s).** The camera lays the line down into a 3D plane. The mark becomes a puck that carries the partnership through six stages: Discover, Match, Negotiate, Brief, Manage and Deliver. Each stage's diagram animates as it is reached, and the line lights up behind the puck. The camera pulls back to show the whole system, then the stages gather into one stack.
4. **The payoff (18–25s).** The stack becomes a point, and the point draws out into a line. "CREATORS DRIVE CULTURE." rises out of that line, then "PARTNERSHIPS WITHOUT THE NOISE." (NOISE arrives scrambled and settles). Last comes the lockup and withsignal.agency.

There are no invented brands, creators, figures, logos or results. The stage diagrams are abstract and contain no fake product data.

### Render

```bash
cd video && npm i
npx remotion render SignalFilm out/signal-film-16x9.mp4 --crf=16
npx remotion render SignalFilmVertical out/signal-film-9x16.mp4 --crf=16
```

### Where things live (`src/film/`)

| File | What it holds |
| --- | --- |
| `timeline.ts` | Every cue, in seconds. Retime the film here. |
| `layout.ts` | All geometry for both aspect ratios. Positions are distances *along* the brands→creators line, which is how the vertical version reuses the same animation. |
| `time.ts` | Easing curves (`EASE`), windowed progress `k()`, camera keyframes `keys()`, speed-based blur. |
| `World.tsx` | Beats 1–3 in one 3D space: the sides, the line, the mark/puck, the stages and the camera. |
| `Overlay.tsx` · `Payoff.tsx` | Flat screen text over the world, and beat 4 with the lockup. |
| `Mark.tsx` | The official mark, split into its two leaves along the gap between them. |
| `StageCard.tsx` | The six stage tiles and their diagrams. |
| `metrics.ts` | Glyph widths read from the bundled fonts by `scripts/measure-fonts.py`, so placement is exact without measuring in the browser. |

**Sound** is in `public/audio/signal-film.wav`. It is synthesised from sine waves and noise by `scripts/make-sound.py`, so there is nothing to license and no music. If you change `timeline.ts`, update the cue times in that script and re-run it. Pass `sound: false` to render silent.

**Type:** Big Shoulders Display 800 for statements, Syne for labels, Montserrat for sentences. These are the site's three registers. All three are bundled under the SIL Open Font License.

---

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
