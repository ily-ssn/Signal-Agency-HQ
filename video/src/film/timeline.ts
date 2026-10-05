// The whole film's choreography, in seconds. One table, so pacing can be
// tuned without hunting through components. Beats overlap on purpose: each
// one starts while the previous is still moving, which is what makes the
// piece read as one continuous shot rather than a sequence of slides.

export const DURATION = 25;

export const T = {
  // ── Beat 1 · the problem ─────────────────────────────────────────────
  line1In: 0.3, //        "Brands need creators."
  line2In: 1.2, //        "Creators need opportunities."
  restOut: 2.3, //        everything but the two nouns leaves
  roll: [2.7, 3.15], //  Brands → BRANDS, Creators → CREATORS
  travel: [2.68, 3.6], // the nouns take opposite sides
  nodes: 3.5, //          an end-point beside each word
  reach: [3.6, 4.2], //  lines reach for each other… and stop short
  dot: 4.25, //           something arrives in the gap
  close: [4.3, 4.55], //  the lines meet it
  lit: [4.45, 5.0], //    and light up, from the middle out
  iris: [4.75, 5.8], //   the dot opens into the dark ground

  // ── Beat 2 · Signal ──────────────────────────────────────────────────
  leaves: [5.0, 6.05], // the mark's two halves arrive from either side
  gapOpen: [5.05, 5.9],
  converge: [5.6, 6.7], // the sides draw in towards Signal
  kicker: 6.2,
  pulses: [
    [6.4, 6.95, "in-a"], // brands → Signal
    [6.95, 7.5, "out-b"], // Signal → creators
    [7.25, 7.8, "in-b"], // creators → Signal
    [7.8, 8.35, "out-a"], // Signal → brands
  ] as const,
  copyIn: 6.75,
  copy2In: 7.15,
  copyOut: 8.7,

  // ── Beat 3 · the work ────────────────────────────────────────────────
  tilt: [9.0, 10.5], //   the camera lays the line down into a plane
  spread: [9.05, 10.4], // the sides move out to the ends of the line
  cardsIn: 9.65, //       stages rise along it (staggered)
  firstArrive: 10.75, //  the Signal puck reaches stage 1
  perStage: 0.88, //      …and each stage after
  move: 0.5, //           of which, travelling
  toCreators: [15.25, 15.95],
  pullBack: [15.55, 16.85],
  collapse: [16.8, 17.7], // stages gather into one stack
  flatten: [17.0, 17.85],
  vanish: [17.5, 18.0], //  …and the stack becomes a point

  // ── Beat 4 · the payoff ──────────────────────────────────────────────
  rule: [17.95, 18.4], // the point draws out into a line
  say1: 18.2, //         CREATORS DRIVE / CULTURE.
  unsay1: 20.15,
  say2: 20.5, //         PARTNERSHIPS / WITHOUT THE NOISE.
  unsay2: 21.75,
  ruleOut: [21.95, 22.35],
  lockup: [22.1, 22.9],
  wordmark: [22.45, 23.1],
  url: 22.8,
} as const;

/** Arrival time of the Signal puck at stage i (0-based). */
export const arrive = (i: number) => T.firstArrive + i * T.perStage;
