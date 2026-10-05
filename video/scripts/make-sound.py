"""Synthesises the film's sound design to public/audio/signal-film.wav.

Every sound is generated here from sine waves and filtered noise, so there
is nothing to license. Cue times mirror src/film/timeline.ts; if the
timeline moves, update CUES and re-run:  python3 scripts/make-sound.py

Kept deliberately quiet (master peak about -7 dBFS): the film must work
muted, and the sound only marks what the picture is already doing.
"""
import math, random, struct, wave

SR = 48000
DUR = 25.0
N = int(SR * DUR)
buf = [0.0] * N
rng = random.Random(7)  # deterministic


def add(t0, samples, gain=1.0):
    i0 = int(t0 * SR)
    for j, v in enumerate(samples):
        i = i0 + j
        if 0 <= i < N:
            buf[i] += v * gain


def env(n, attack, decay_tau):
    a = max(1, int(attack * SR))
    return [(j / a) if j < a else math.exp(-(j - a) / (decay_tau * SR)) for j in range(n)]


def noise(n):
    return [rng.uniform(-1, 1) for _ in range(n)]


def lowpass(x, cutoff):
    a = 1 - math.exp(-2 * math.pi * cutoff / SR)
    y, s = [], 0.0
    for v in x:
        s += a * (v - s)
        y.append(s)
    return y


def sweep_lowpass(x, c0, c1):
    y, s, n = [], 0.0, len(x)
    for j, v in enumerate(x):
        c = c0 * (c1 / c0) ** (j / n)
        s += (1 - math.exp(-2 * math.pi * c / SR)) * (v - s)
        y.append(s)
    return y


def whoosh(dur, c0, c1, peak_at=0.6):
    n = int(dur * SR)
    x = sweep_lowpass(noise(n), c0, c1)
    p = int(n * peak_at)
    shape = [(j / p) ** 2 if j < p else ((n - j) / (n - p)) ** 1.5 for j in range(n)]
    return [a * b for a, b in zip(x, shape)]


def tone(freq, dur, attack=0.004, tau=0.25, partials=((1, 1.0),)):
    n = int(dur * SR)
    e = env(n, attack, tau)
    return [e[j] * sum(g * math.sin(2 * math.pi * freq * m * j / SR) for m, g in partials) for j in range(n)]


def tick(freq=2400, dur=0.05):
    return tone(freq, dur, attack=0.001, tau=0.012)


def sub(freq=52, dur=1.6, attack=0.02, tau=0.45):
    n = int(dur * SR)
    e = env(n, attack, tau)
    return [e[j] * math.sin(2 * math.pi * freq * j / SR * (1 + 0.6 * math.exp(-j / (0.05 * SR)))) for j in range(n)]


BELL = ((1, 1.0), (2.01, 0.28), (3.02, 0.12))

# ── Bed: a low, slow pad that darkens once Signal arrives ────────────────
for j in range(N):
    t = j / SR
    fade = min(1, t / 1.5) * min(1, (DUR - t) / 1.2)
    lift = 0.5 + 0.5 * min(1, max(0, (t - 4.8) / 1.5))
    lfo = 0.75 + 0.25 * math.sin(2 * math.pi * 0.11 * t)
    v = sum(math.sin(2 * math.pi * f * t) for f in (110.0, 110.4, 164.8)) / 3
    buf[j] += v * 0.018 * fade * lift * lfo

# ── Beat 1 ───────────────────────────────────────────────────────────────
add(0.28, whoosh(0.6, 900, 4000, 0.4), 0.05)
add(1.18, whoosh(0.6, 900, 4000, 0.4), 0.05)
add(2.62, whoosh(0.95, 600, 5000, 0.55), 0.09)  # the nouns take their sides
add(3.5, tick(2600), 0.07)
add(3.53, tick(2200), 0.07)
add(4.25, tone(880, 0.6, tau=0.12, partials=BELL), 0.09)  # the dot
add(4.2, whoosh(0.6, 300, 2500, 0.95), 0.07)  # rise into the iris
add(4.75, sub(48, 2.2, attack=0.15, tau=0.7), 0.28)

# ── Beat 2 ───────────────────────────────────────────────────────────────
add(5.02, whoosh(0.9, 500, 3500, 0.85), 0.07)  # halves travel in
add(5.95, sub(60, 1.2, tau=0.3), 0.22)  # …and lock
add(5.95, tone(659.3, 2.4, tau=0.9, partials=BELL), 0.06)
add(5.97, tone(987.8, 2.2, tau=0.8, partials=BELL), 0.035)
for t0 in (6.95, 7.8):  # information arriving at Signal
    add(t0, tone(1318.5, 0.4, tau=0.08), 0.045)

# ── Beat 3 ───────────────────────────────────────────────────────────────
add(8.95, whoosh(1.6, 250, 3000, 0.7), 0.11)  # the camera lays the line down
scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]  # a rising pentatonic line
for i, f in enumerate(scale):
    t0 = 10.75 + i * 0.88
    add(t0 - 0.5, whoosh(0.5, 800, 3000, 0.7), 0.035)
    add(t0, tick(3000, 0.03), 0.05)
    add(t0 + 0.01, tone(f, 0.9, tau=0.22, partials=BELL), 0.05)
add(15.5, whoosh(1.4, 3000, 400, 0.4), 0.08)  # pull back
add(16.8, whoosh(1.0, 400, 4000, 0.8), 0.09)  # gather
add(17.75, sub(70, 0.6, tau=0.12), 0.14)  # the stack becomes a point

# ── Beat 4 ───────────────────────────────────────────────────────────────
n = int(0.4 * SR)
add(17.95, [math.sin(2 * math.pi * (300 + 2200 * (j / n) ** 2) * j / SR) * (1 - j / n) for j in range(n)], 0.03)  # the line draws out
add(18.2, sub(46, 1.4, tau=0.4), 0.26)
add(18.2, lowpass(whoosh(0.35, 2000, 6000, 0.1), 5000), 0.05)
add(20.15, whoosh(0.4, 4000, 800, 0.2), 0.05)
add(20.5, sub(46, 1.4, tau=0.4), 0.24)
# "NOISE": a brief crackle that clears to silence, exactly as the type settles.
crackle = [(rng.uniform(-1, 1) if rng.random() < 0.08 else 0) * math.exp(-j / (0.18 * SR)) for j in range(int(0.6 * SR))]
add(20.75, lowpass(crackle, 6000), 0.18)
add(21.9, whoosh(0.5, 3000, 600, 0.3), 0.05)
# The lockup: the same two notes as the first lock, now resolved into a chord.
add(22.5, sub(55, 2.5, attack=0.03, tau=0.6), 0.22)
for f, g in ((523.25, 0.06), (659.25, 0.05), (987.77, 0.03)):
    add(22.5, tone(f, 2.05, attack=0.006, tau=1.1, partials=BELL), g)

# ── Master: gentle soft clip, normalise to -7 dBFS, short tail fade ─────
buf = [math.tanh(v * 1.4) / 1.4 for v in buf]
peak = max(abs(v) for v in buf) or 1
target = 10 ** (-7 / 20)
out = wave.open("public/audio/signal-film.wav", "wb")
out.setnchannels(2)
out.setsampwidth(2)
out.setframerate(SR)
frames = bytearray()
for j, v in enumerate(buf):
    tail = min(1.0, (N - j) / (0.4 * SR))
    s = int(max(-1, min(1, v / peak * target * tail)) * 32767)
    frames += struct.pack("<hh", s, s)
out.writeframes(bytes(frames))
out.close()
print("peak scaled from", round(peak, 3), "to -7 dBFS")
