"""AP Villas reels engine: original backing music, made from scratch (no samples, no third-party audio).

The fallback when no licensed track is set for the day, and the music of the sample reels. A cinematic Indian
instrumental: tanpura drone, warm string pad, plucked sitar/santoor melody in a raga scale (Karplus-Strong),
soft tabla theka, sub bass, riser and impact into the drop, plate reverb.

usage: python scripts/reels/make_music.py OUT.wav [seconds] [style] [seed]
styles: cinematic (78 bpm, Yaman), devotional (92 bpm, Bhairav), upbeat (108 bpm, Kafi)
"""
import json, sys
import numpy as np, soundfile as sf

SR = 44100
STYLES = {
    "cinematic": dict(bpm=78, scale=[0, 2, 4, 6, 7, 9, 11], root=146.83),   # D, Yaman
    "devotional": dict(bpm=92, scale=[0, 1, 4, 5, 7, 8, 11], root=138.59),  # C#, Bhairav
    "upbeat": dict(bpm=108, scale=[0, 2, 3, 5, 7, 9, 10], root=155.56),     # D#, Kafi
}


def lowpass(x, cutoff):
    k = 1 << int(np.ceil(np.log2(len(x) + 1)))
    X = np.fft.rfft(x, k); f = np.fft.rfftfreq(k, 1 / SR)
    X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, k)[:len(x)]


def main(out, dur=24.0, style="cinematic", seed=11):
    st = STYLES[style]; rng = np.random.default_rng(seed)
    beat = 60 / st["bpm"]; N = int(SR * dur)
    L = np.zeros(N); R = np.zeros(N)
    t_all = np.arange(N) / SR

    def add(sig, start, gain=1.0, pan=0.0):
        i = int(start * SR)
        if i >= N or i < 0: return
        s = sig[: N - i] * gain
        L[i:i + len(s)] += s * np.sqrt(0.5 * (1 - pan)); R[i:i + len(s)] += s * np.sqrt(0.5 * (1 + pan))

    def hz(deg, octave=0):
        sc = st["scale"]; o, d = divmod(deg, len(sc))
        return st["root"] * 2 ** ((sc[d] + 12 * (o + octave)) / 12)

    def pluck(freq, length=2.0, bright=0.5, buzz=True):
        """Karplus-Strong string, computed one delay-line period at a time; jawari buzz from soft clipping."""
        n = int(length * SR); p = max(2, int(round(SR / freq)))
        buf = rng.uniform(-1, 1, p) * (0.55 + 0.45 * bright)
        buf = lowpass(np.tile(buf, 3), 2000 + 6000 * bright)[:p]
        blocks = []; damp = 0.9965
        for _ in range(n // p + 1):
            blocks.append(buf.copy())
            nxt = damp * 0.5 * (buf + np.roll(buf, -1))
            buf = np.tanh(nxt * 1.6) / 1.45 if buzz else nxt
        out = np.concatenate(blocks)[:n]
        return out * np.minimum(1, np.arange(n) / (0.002 * SR))

    def pad(freqs, length, attack=1.2, release=1.5):
        n = int(length * SR); t = np.arange(n) / SR
        s = np.zeros(n)
        for f in freqs:
            for det in (-0.12, 0.0, 0.1):  # detuned saws = string section
                ph = 2 * np.pi * f * (1 + det / 100) * t + rng.random() * 6
                s += sum(np.sin(k * ph) / k for k in range(1, 9))
        s = lowpass(s, 1300)
        env = np.minimum(1, t / attack) * np.clip((length - t) / release, 0, 1)
        return s * env / (len(freqs) * 6)

    def tabla_dha(length=0.6):
        n = int(length * SR); t = np.arange(n) / SR
        f = 88 + 55 * np.exp(-t * 14)
        bayan = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5)
        dayan = sum(np.sin(2 * np.pi * 330 * m * t) * np.exp(-t * (9 + m * 4)) for m in (1, 2.0, 2.98, 4.1)) * 0.35
        return bayan * 0.9 + dayan + rng.standard_normal(n) * np.exp(-t * 180) * 0.25

    def tabla_na(length=0.4, f0=360):
        n = int(length * SR); t = np.arange(n) / SR
        return sum(np.sin(2 * np.pi * f0 * m * t) * np.exp(-t * (11 + m * 5)) for m in (1, 2.0, 3.01)) * 0.5 + rng.standard_normal(n) * np.exp(-t * 200) * 0.2

    def tabla_ge(length=0.7):
        n = int(length * SR); t = np.arange(n) / SR
        f = 72 + 70 * np.exp(-t * 6)  # bayan meend
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.5)

    def sub(freq, length):
        n = int(length * SR); t = np.arange(n) / SR
        return np.sin(2 * np.pi * freq * t) * np.minimum(1, t / 0.02) * np.exp(-t * 1.1)

    def impact(length=2.5):
        n = int(length * SR); t = np.arange(n) / SR
        f = 38 + 62 * np.exp(-t * 18)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2) + lowpass(rng.standard_normal(n), 2500) * np.exp(-t * 6) * 0.6

    def bell(f0, length=4.0):
        n = int(length * SR); t = np.arange(n) / SR
        return sum(g * np.sin(2 * np.pi * f0 * r * t) * np.exp(-t * (0.9 + r * 0.35)) for r, g in zip((1, 2.76, 5.4, 8.93), (1, .55, .3, .15)))

    # ---------------------------------------------------- arrangement
    drop = beat * (4 if st["bpm"] >= 90 else 3)
    for f, g in ((hz(0, -1), .10), (hz(4, -1), .06), (hz(0, 0), .05)):  # tanpura
        jw = 1 + 0.0015 * np.sin(2 * np.pi * 0.23 * t_all + rng.random() * 6)
        s = sum((0.62 ** k) * np.sin(2 * np.pi * f * (k + 1) * jw * t_all) for k in range(7))
        s *= 0.8 + 0.2 * np.sin(2 * np.pi * t_all / (beat * 4))
        L += s * g * 0.9; R += s * g * 1.1
    add(bell(hz(7, 1)), 0.05, .2, -.3)
    add(pad([hz(0), hz(4), hz(7)], drop + 0.6, attack=drop * 0.8), 0, .9)
    for i, d in enumerate([4, 3, 2, 0]):  # alap
        add(pluck(hz(d, 1), 2.2, 0.4), 0.15 + i * drop / 4, .34, .2)
    rn = int(drop * SR)
    add(lowpass(rng.standard_normal(rn), 3000) * np.linspace(0, 1, rn) ** 3 * 0.22, 0)
    add(impact(), drop, .55)

    phrases = [[0, 2, 4, 2, 4, 5, 4, 2], [4, 5, 7, 5, 4, 2, 1, 0], [2, 4, 5, 7, 8, 7, 5, 4], [4, 2, 1, 0, -1, 0, 2, 0]]
    chords = [[0, 2, 4], [-2, 0, 2], [3, 5, 7], [4, 6, 8]]
    theka = [(tabla_dha, .7), (tabla_ge, .45), (tabla_na, .35), (tabla_na, .3), (tabla_na, .3), (tabla_ge, .35), (tabla_dha, .6), (tabla_na, .3)]
    bar = beat * 4; b = 0
    while drop + b * bar < dur - 1.5:
        s0 = drop + b * bar
        ch = chords[b % len(chords)]
        add(pad([hz(c) for c in ch], bar + 1.2, attack=0.4, release=1.0), s0, 1.0)
        add(sub(hz(ch[0], -2), bar * 0.95), s0, .35)
        for k, (fn, g) in enumerate(theka):
            add(fn(), s0 + k * beat / 2, g * (0.8 if b == 0 else 1.0), -.15 + 0.3 * (k % 2))
        for k, d in enumerate(phrases[b % len(phrases)]):
            add(pluck(hz(d, 1), 1.8, 0.55 + 0.3 * (k == 0)), s0 + k * beat / 2 + 0.004 * rng.standard_normal(), .4 if k % 2 == 0 else .3, .25)
        if b % 2 == 1:
            add(bell(hz(4, 2), 3.0), s0 + bar - beat / 2, .07, .4)
        b += 1
    add(pad([hz(0), hz(2), hz(4), hz(0, 1)], 3.6, attack=0.3, release=2.5), max(0, dur - 3.7), 1.1)
    add(bell(hz(0, 2), 4.0), max(0, dur - 3.4), .16)

    def rev(x, seed2):
        n = int(2.2 * SR); r2 = np.random.default_rng(seed2)
        ir = lowpass(r2.standard_normal(n) * np.exp(-np.arange(n) / SR * 3.2), 6000); ir /= np.abs(ir).sum() / 4
        k = 1 << int(np.ceil(np.log2(len(x) + n)))
        return np.fft.irfft(np.fft.rfft(x, k) * np.fft.rfft(ir, k), k)[:len(x)]
    L, R = L + 0.3 * rev(L, 1), R + 0.3 * rev(R, 2)
    fo = int(1.6 * SR); L[-fo:] *= np.linspace(1, 0, fo) ** 1.5; R[-fo:] *= np.linspace(1, 0, fo) ** 1.5
    mix = np.stack([L, R], 1); mix /= np.abs(mix).max() / 0.95
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)
    sf.write(out, (mix * 0.93).astype(np.float32), SR)
    json.dump({"bpm": st["bpm"], "drop": round(drop, 3), "style": style, "seed": seed}, open(out + ".json", "w"))
    print(f"wrote {out}: {dur}s {style} {st['bpm']}bpm drop at {drop:.2f}s")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], float(a[1]) if len(a) > 1 else 24.0, a[2] if len(a) > 2 else "cinematic", int(a[3]) if len(a) > 3 else 11)
