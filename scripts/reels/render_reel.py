"""AP Villas reels engine: renderer (cinematic style).

Turns a reel spec (from plan.py) into a 1080x1920 H.264 MP4: slow camera moves towards each photo's focal point,
cuts and transitions on the music's beats (crossfade, whip pan, zoom blur, light leak), a film grade with bloom,
grain and vignette, one small serif line of text at a time, and whooshes under the transitions.

Every reel carries the logo, the WhatsApp number and the website (owner request 27 Dec 2026): a small brand line
near the bottom through the whole reel, and large on the closing card. Number and site come from
content/business-facts.json, never from the spec.

usage: python scripts/reels/render_reel.py SPEC.json OUT.mp4 [--thumb OUT.jpg]

Spec (paths relative to the repo root):
  music        audio muxed into the video (own track or licensed library track)
  beats_from   optional audio whose beats drive the edit (e.g. the Instagram trending song); default: music
  mute_music   true -> only the whooshes are in the file (Instagram lays the trending song over it)
  hook         {photo, lines: [line, small line?], credit?}
  shots        [{photo, move?: push|pull|drift_left|drift_right|rise, transition?: cut|fade|whip|zoom|leak, credit?}]
  captions     [{text, sub?, shots: [first, last]}]          one small line at a time
  endcard      {tag, cta, seconds}
  beats_per_shot  list cycled over the shots (default [2])
  max_seconds  cap on length (default 45)
"""
import json, math, os, subprocess, sys, tempfile
import numpy as np, librosa, soundfile as sf
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, FPS = 1080, 1920, 30
GOLD = (214, 178, 96); GREEN = (24, 66, 48); WHITE = (255, 255, 255); CREAM = (250, 247, 240)
TEXT_Y = 470          # the story line sits in the upper third, clear of the app's own top buttons
BRAND_Y = 1330        # brand line sits above the caption/username area that Reels and Shorts draw at the bottom

FACTS = json.load(open(os.path.join(ROOT, "content", "business-facts.json")))["business"]
PHONE = FACTS["whatsapp_number"]
SITE = FACTS["website"].replace("https://", "").replace("www.", "").rstrip("/")
NAME = FACTS["name"]


def rp(p):
    return p if os.path.isabs(p) else os.path.join(ROOT, p)


def site_font(name):
    out = os.path.join(tempfile.gettempdir(), "apv-" + name + ".ttf")
    if not os.path.exists(out):
        from fontTools.ttLib import TTFont
        f = TTFont(os.path.join(ROOT, "assets", "fonts", name + ".woff2")); f.flavor = None; f.save(out)
    return out


SERIF = site_font("cormorant-garamond-latin"); SANS = site_font("hanken-grotesk-latin"); ITALIC = site_font("newsreader-italic-latin")


def font(path, size, wght):
    f = ImageFont.truetype(path, size)
    try: f.set_variation_by_axes([wght])
    except Exception: pass
    return f


# ------------------------------------------------------------------ beats
def beat_grid(audio, drop_at=None):
    y, sr = librosa.load(audio, sr=22050)
    _, bt = librosa.beat.beat_track(y=y, sr=sr, units="time")
    bt = [float(b) for b in bt]
    if len(bt) < 4: bt = list(np.arange(0.6, len(y) / sr, 0.6))
    beat = float(np.median(np.diff(bt)))
    rms = librosa.feature.rms(y=y)[0]; rt = librosa.times_like(rms, sr=sr)
    def loud(a, b):
        i, j = np.searchsorted(rt, a), np.searchsorted(rt, b)
        return float(rms[i:max(i + 1, j)].mean())
    cands = sorted({round(bt[0] - k * beat, 3) for k in range(12) if bt[0] - k * beat > 1.2} | {b for b in bt if 1.2 <= b < 7})
    drop = drop_at if drop_at else max(cands, key=lambda t: loud(t, t + 0.4) / max(1e-4, loud(t - 0.8, t - 0.05))) if cands else bt[0]
    if drop_at:   # we know where the drop is (our own music): snap it to the nearest detected beat
        near = min(bt, key=lambda b: abs(b - drop_at)); drop = near if abs(near - drop_at) < beat * 0.3 else drop_at
    early = [drop + k * beat for k in range(1, 20) if drop + k * beat < bt[0] - beat * 0.5]
    grid = [drop] + early + [b for b in bt if b > (early[-1] if early else drop) + beat * 0.5]
    return grid, beat, drop, len(y) / sr


# ------------------------------------------------------------------ images
def load(path):
    im = ImageOps.exif_transpose(Image.open(rp(path))).convert("RGB")
    im = ImageEnhance.Sharpness(im).enhance(1.15)
    return im


def focal_point(im):
    """Where the eye goes: brightness-weighted detail, so push-ins land on lamps, art and bedheads, not blank walls."""
    a = np.asarray(im.convert("L").resize((96, int(96 * im.height / im.width))), np.float32) / 255
    gy, gx = np.gradient(a); e = np.hypot(gx, gy) * (0.4 + a)
    e[:, :6] = e[:, -6:] = 0; e[:4] = e[-4:] = 0
    ys, xs = np.mgrid[0:e.shape[0], 0:e.shape[1]]
    s = e.sum() or 1
    fx, fy = (xs * e).sum() / s / e.shape[1], (ys * e).sum() / s / e.shape[0]
    return 0.5 + (fx - 0.5) * 0.7, 0.5 + (fy - 0.5) * 0.7   # pull towards centre: never a jarring crop


def prep(path, scale=1.18):
    im = load(path)
    if im.width > im.height * 0.9:
        # landscape: a hard crop to 9:16 would throw away most of the photo and look soft, so the photo sits
        # full-width on a blurred, darkened copy of itself (the "cinematic still" look)
        canvas_w, canvas_h = int(W * scale), int(H * scale)
        bg = im.resize((max(1, int(im.width * canvas_h / im.height)), canvas_h), Image.LANCZOS)
        bg = bg.crop(((bg.width - canvas_w) // 2, 0, (bg.width - canvas_w) // 2 + canvas_w, canvas_h)).filter(ImageFilter.GaussianBlur(45))
        bg = ImageEnhance.Brightness(bg).enhance(0.5)
        fw = int(canvas_w * 0.98); fg = im.resize((fw, int(im.height * fw / im.width)), Image.LANCZOS)
        bg.paste(fg, ((canvas_w - fw) // 2, (canvas_h - fg.height) // 2 + int(canvas_h * 0.03)))
        return bg, (0.5, 0.5)
    s = max(W * scale / im.width, H * scale / im.height)
    big = im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS)
    return big, focal_point(im)


MOVES = {"push": (1.0, 1.09, 0.0, 0.0), "pull": (1.09, 1.0, 0.0, 0.0), "drift_left": (1.05, 1.07, 1.0, 0.0),
         "drift_right": (1.05, 1.07, -1.0, 0.0), "rise": (1.05, 1.07, 0.0, 1.0)}


def camera(item, prog, t, punch=0.0):
    """Slow eased move towards the focal point, plus a faint handheld sway."""
    big, (fx, fy) = item["img"]
    bw, bh = big.size
    z0, z1, px, py = MOVES.get(item.get("move", "push"), MOVES["push"])
    e = 1 - (1 - prog) ** 2.2                        # ease-out: motion settles as the shot ends
    z = (z0 + (z1 - z0) * e) * (1 + punch)
    m = min(bw / W, bh / H) / 1.18
    cw, ch = W * m / z, H * m / z
    cx = bw * (0.5 + (fx - 0.5) * e) + px * (e - 0.5) * (bw - cw) * 0.5 + math.sin(t * 1.3) * bw * 0.0025
    cy = bh * (0.5 + (fy - 0.5) * e) + py * (e - 0.5) * (bh - ch) * 0.5 + math.cos(t * 1.1) * bh * 0.0025
    cx = min(max(cx, cw / 2), bw - cw / 2); cy = min(max(cy, ch / 2), bh - ch / 2)
    fr = big.resize((W, H), Image.BICUBIC, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2))
    return np.asarray(fr, np.float32) / 255


# ------------------------------------------------------------------ film look
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIGNETTE = (1 - 0.42 * (((_xx - W / 2) / (W * 0.62)) ** 2 + ((_yy - H * 0.48) / (H * 0.62)) ** 2) ** 1.3).clip(0.35, 1)[..., None]
SHADE = (1 - 0.55 * np.clip((_yy - H * 0.58) / (H * 0.42), 0, 1) ** 1.6)[..., None]     # darker bottom for the brand line
TOPSHADE = (1 - 0.45 * np.clip((H * 0.40 - _yy) / (H * 0.40), 0, 1) ** 1.3)[..., None]  # darker top for the story line
del _yy, _xx
_rng = np.random.default_rng(3)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 0.017) for _ in range(6)]


def grade(a, i):
    # filmic tone curve, warm highlights and teal-ish shadows
    a = np.clip(a, 0, 1)
    a = a * a * (3 - 2 * a) * 0.35 + a * 0.65
    lum = a.mean(2, keepdims=True)
    warm = np.array([1.045, 1.0, 0.93], np.float32); cool = np.array([0.95, 1.0, 1.04], np.float32)
    a = a * (cool + (warm - cool) * lum)
    a = lum + (a - lum) * 1.08
    # bloom: soft glow from highlights (lamps, windows), computed small and scaled up
    small = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((W // 4, H // 4), Image.BILINEAR)
    hi = np.asarray(small, np.float32) / 255
    hi = np.clip((hi - 0.72) / 0.28, 0, 1) * hi
    glow = Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)).resize((W, H), Image.BILINEAR)
    g = np.asarray(glow, np.float32) / 255 * np.array([1.0, 0.85, 0.6], np.float32)
    a = 1 - (1 - a) * (1 - g * 0.55)
    a = a * VIGNETTE * SHADE * TOPSHADE
    gr = GRAIN[i % len(GRAIN)]
    a = a + np.repeat(np.repeat(gr, 2, 0), 2, 1)[..., None]
    return np.clip(a, 0, 1)


def light_leak(t, strength):
    """Warm moving light from one edge, used on 'leak' transitions."""
    if strength <= 0: return 0
    x = np.linspace(0, 1, W, dtype=np.float32)[None, :]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    cx = 0.15 + 0.7 * ((t * 0.9) % 1)
    blob = np.exp(-(((x - cx) / 0.35) ** 2 + ((y - 0.35) / 0.5) ** 2))
    return (blob[..., None] * np.array([1.0, 0.62, 0.25], np.float32) * strength)


# ------------------------------------------------------------------ text
def text_rgba(lines, y0, size=64, small=36, italic_first=False):
    """Small, elegant story text: serif, centred, soft shadow, no boxes."""
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    y = y0; blocks = []
    for n, (kind, txt) in enumerate(lines):
        f = font(SANS, small, 600) if kind == "small" else (font(ITALIC, size, 420) if italic_first and n == 0 else font(SERIF, size, 560))
        rows, cur = [], ""
        for w_ in txt.split():
            t = (cur + " " + w_).strip()
            if d.textlength(t, font=f) > W - 220 and cur: rows.append(cur); cur = w_
            else: cur = t
        rows.append(cur)
        for r in rows:
            blocks.append(((W - d.textlength(r, font=f)) / 2, y, r, f, kind)); y += int((small if kind == "small" else size) * 1.22)
        y += 10
    # two shadows: a wide soft glow that keeps white text readable on bright rooms, and a tight one for crisp edges
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    for x, yy, r, f, k in blocks: gd.text((x, yy), r, font=f, fill=(0, 0, 0, 150), stroke_width=10, stroke_fill=(0, 0, 0, 150))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    for x, yy, r, f, k in blocks: sd.text((x, yy + 2), r, font=f, fill=(0, 0, 0, 220))
    lay = Image.alpha_composite(Image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(22)), sh.filter(ImageFilter.GaussianBlur(4))), lay)
    d = ImageDraw.Draw(lay)
    for x, yy, r, f, k in blocks:
        d.text((x, yy), r, font=f, fill=(GOLD if k == "small" else WHITE) + (255,))
    return lay


def brand_rgba():
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    em = Image.open(os.path.join(ROOT, "assets", "brand", "logo-emblem.png")).convert("RGBA")
    em = em.resize((64, int(em.height * 64 / em.width)), Image.LANCZOS)
    f1 = font(SERIF, 44, 600); f2 = font(SANS, 30, 600)
    l1 = NAME; l2 = f"WhatsApp {PHONE}   ·   {SITE}"
    w1 = d.textlength(l1, font=f1); w2 = d.textlength(l2, font=f2)
    blockw = em.width + 18 + w1; x0 = (W - blockw) / 2
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.text((x0 + em.width + 18, BRAND_Y + 12), l1, font=f1, fill=(0, 0, 0, 220)); sd.text(((W - w2) / 2, BRAND_Y + 80), l2, font=f2, fill=(0, 0, 0, 220))
    lay = Image.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)), lay); d = ImageDraw.Draw(lay)
    lay.alpha_composite(em, (int(x0), BRAND_Y))
    d.text((x0 + em.width + 18, BRAND_Y + 10), l1, font=f1, fill=WHITE + (255,))
    d.line(((W - w2) / 2, BRAND_Y + 70, (W + w2) / 2, BRAND_Y + 70), fill=GOLD + (150,), width=1)
    d.text(((W - w2) / 2, BRAND_Y + 78), l2, font=f2, fill=(236, 226, 200, 255))
    return lay


def premult(lay):
    a = np.asarray(lay, np.float32) / 255
    return a[..., :3] * a[..., 3:4], a[..., 3:4]


def over(base, layer, alpha=1.0, dy=0):
    rgb, a = layer
    if dy:
        rgb = np.roll(rgb, dy, 0); a = np.roll(a, dy, 0)
    return base * (1 - a * alpha) + rgb * alpha


def word_reveal(lines, y0, size, small, t, t0, step, **kw):
    """Words appear one by one (one per half-beat) with a short fade: the line 'types' itself to the music."""
    words = [(k, w) for k, txt in lines for w in txt.split()]
    shown = int(max(0, (t - t0) / step)) + 1
    out, i = [], 0
    for k, txt in lines:
        ws = txt.split(); keep = ws[:max(0, min(len(ws), shown - i))]; i += len(ws)
        if keep: out.append((k, " ".join(keep)))
    return out, shown >= len(words)


# ------------------------------------------------------------------ sound design
def whoosh(dur=0.5, sr=48000, seed=0):
    r = np.random.default_rng(seed); n = int(dur * sr); t = np.arange(n) / sr
    x = r.standard_normal(n)
    k = 1 << int(np.ceil(np.log2(n)))
    X = np.fft.rfft(x, k); f = np.fft.rfftfreq(k, 1 / sr)
    X *= np.exp(-((np.log(f + 1) - np.log(2500)) ** 2) / 1.2)
    x = np.fft.irfft(X, k)[:n]
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2.5
    x = x * env; return x / (np.abs(x).max() + 1e-9)


def mix_audio(music, sfx_times, dur, mute_music, out):
    sr = 48000; n = int(dur * sr)
    if mute_music:
        mix = np.zeros((n, 2), np.float32)
    else:
        y, _ = librosa.load(music, sr=sr, mono=False)
        y = np.atleast_2d(y).T if y.ndim == 1 else y.T
        if y.shape[1] == 1: y = np.repeat(y, 2, 1)
        mix = np.zeros((n, 2), np.float32); m = min(n, len(y)); mix[:m] = y[:m]
        fo = int(0.8 * sr); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
    for k, (tt, kind) in enumerate(sfx_times):
        w = whoosh(0.55 if kind == "whip" else 0.8, sr, k) * (0.22 if kind == "whip" else 0.16)
        i = int(max(0, tt - (0.3 if kind == "whip" else 0.5)) * sr)
        seg = w[: max(0, n - i)]; pan = 0.5 + 0.4 * math.sin(k * 2.1)
        mix[i:i + len(seg), 0] += seg * (1 - pan) * 1.4; mix[i:i + len(seg), 1] += seg * pan * 1.4
    peak = np.abs(mix).max()
    if peak > 0.98: mix *= 0.98 / peak
    sf.write(out, mix, sr)


# ------------------------------------------------------------------ main
def render(spec, out, thumb=None):
    music = rp(spec["music"])
    grid, beat, drop, dur = beat_grid(rp(spec.get("beats_from") or spec["music"]), None if spec.get("beats_from") else spec.get("drop_at"))
    if not spec.get("mute_music"): dur = min(dur, librosa.get_duration(path=music))
    dur = min(dur, float(spec.get("max_seconds", 45)))
    ec = spec["endcard"]; end_t = dur - ec.get("seconds", 3.2)

    # --- shot timing on the beat grid
    bps = spec.get("beats_per_shot") or [2]
    shots, gi = [], 0
    for si, s in enumerate(spec["shots"]):
        if gi >= len(grid) - 1: break
        n = bps[si % len(bps)]
        t0, t1 = grid[gi], grid[min(gi + n, len(grid) - 1)]
        if t0 >= end_t - 0.3: break
        t1 = min(t1, end_t)
        if end_t - t1 < beat * 0.9: t1 = end_t
        if t1 - t0 < beat * 0.9 and shots: shots[-1]["t1"] = t1; break
        shots.append(dict(s, t0=t0, t1=t1)); gi += n
    if shots[-1]["t1"] < end_t - 0.05: shots[-1]["t1"] = end_t
    print(f"beat {beat:.3f}s drop {drop:.2f}s duration {dur:.1f}s, {len(shots)} shots, end card at {end_t:.2f}s")

    hook = dict(spec["hook"], move="push")
    hook["img"] = prep(hook["photo"], 1.12)
    for s in shots: s["img"] = prep(s["photo"])
    TR = 0.32   # transition length (s), centred on the cut

    # --- text layers
    hl = hook.get("lines", [])
    hook_lines = [("big", hl[0])] + [("small", l) for l in hl[1:]]
    caps = []
    for c in spec.get("captions", []):
        a, b = c["shots"]
        if a >= len(shots): continue
        caps.append(([("small", c["sub"])] if c.get("sub") else []) + [("big", c["text"])])
        caps[-1] = (caps[-1], shots[a]["t0"] + 0.15, shots[min(b, len(shots) - 1)]["t1"] - 0.1)
    brand = premult(brand_rgba())
    credit_cache = {}
    def credit_layer(txt):
        if txt not in credit_cache:
            lay = Image.new("RGBA", (W, H)); ImageDraw.Draw(lay).text((W - 44, BRAND_Y - 34), txt, font=font(SANS, 21, 450), fill=(255, 255, 255, 150), anchor="ra")
            credit_cache[txt] = premult(lay)
        return credit_cache[txt]
    text_cache = {}
    def text_layer(lines, y0, size, small, italic):
        key = (tuple(lines), y0, size)
        if key not in text_cache: text_cache[key] = premult(text_rgba(lines, y0, size, small, italic))
        return text_cache[key]

    logo = Image.open(os.path.join(ROOT, "assets", "brand", "logo-full.png")).convert("RGBA")
    logo = logo.resize((700, int(logo.height * 700 / logo.width)), Image.LANCZOS)
    def endcard(t):
        p = min(1, (t - end_t) / 0.7); ease = 1 - (1 - p) ** 3
        bg = Image.new("RGB", (W, H), CREAM); d = ImageDraw.Draw(bg)
        d.rectangle((0, 0, W, 14), fill=GOLD); d.rectangle((0, H - 14, W, H), fill=GOLD)
        lay = Image.new("RGBA", (W, H)); ly = 360 + int((1 - ease) * 50)
        lay.alpha_composite(logo, ((W - logo.width) // 2, ly)); dd = ImageDraw.Draw(lay)
        y = ly + logo.height + 36
        dd.line((W / 2 - 110, y, W / 2 + 110, y), fill=GOLD + (255,), width=3)
        for txt, f, yy, col, pill in [(ec.get("tag", ""), font(ITALIC, 56, 400), y + 30, GREEN, False),
                                     (ec.get("cta", "Book direct on WhatsApp"), font(SANS, 42, 600), y + 175, WHITE, True),
                                     (PHONE, font(SANS, 68, 700), y + 300, GREEN, False),
                                     (SITE, font(SANS, 42, 600), y + 410, (170, 132, 52), False)]:
            if not txt: continue
            tw = dd.textlength(txt, font=f)
            if pill: dd.rounded_rectangle(((W - tw) / 2 - 48, yy - 24, (W + tw) / 2 + 48, yy + 74), 48, fill=GREEN + (255,))
            dd.text(((W - tw) / 2, yy), txt, font=f, fill=col + (255,))
        lay.putalpha(lay.getchannel("A").point(lambda v: int(v * ease)))
        return np.asarray(Image.alpha_composite(bg.convert("RGBA"), lay).convert("RGB"), np.float32) / 255

    # --- audio: music + whooshes under whip/zoom transitions
    sfx = [(s["t0"], s.get("transition", "cut")) for s in shots[1:] if s.get("transition") in ("whip", "zoom")]
    sfx.append((end_t, "zoom"))
    wav = out + ".audio.wav"
    mix_audio(music, sfx, dur, spec.get("mute_music"), wav)

    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "4500k", "-bufsize", "9000k",
                           "-tune", "film", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1", "-g", str(FPS), "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                           "-movflags", "+faststart", "-t", f"{dur:.3f}", out], stdin=subprocess.PIPE)
    beats = np.array(grid)
    seq = [dict(hook, t0=0.0, t1=drop)] + shots
    thumb_t = min(1.0, drop * 0.6)

    def shot_frame(s, t, i):
        prog = min(1, max(0, (t - s["t0"]) / max(0.01, s["t1"] - s["t0"])))
        k = int(np.searchsorted(beats, t, side="right") - 1)
        since = t - beats[k] if k >= 0 else 9
        punch = 0.012 * math.exp(-since / 0.12) if t >= drop else 0
        return camera(s, prog, t, punch)

    for i in range(int(dur * FPS)):
        t = i / FPS
        if t >= end_t:
            fr = endcard(t)
            if t - end_t < TR:   # zoom-blur into the end card
                p = (t - end_t) / TR
                prev = grade(shot_frame(seq[-1], t, i), i)
                fr = prev * (1 - p) + fr * p
        else:
            j = max(k for k, s in enumerate(seq) if s["t0"] <= t)
            cur = seq[j]; a = shot_frame(cur, t, i)
            nxt = seq[j + 1] if j + 1 < len(seq) else None
            tr_in = cur.get("transition", "fade" if j == 1 else "cut") if j > 0 else None
            # transition across the cut at cur.t0 (second half) or into nxt (first half)
            if j > 0 and t - cur["t0"] < TR / 2 and tr_in != "cut":
                p = 0.5 + (t - cur["t0"]) / TR
                b = shot_frame(seq[j - 1], t, i); a = blend(b, a, p, tr_in, t)
            elif nxt and nxt["t0"] - t < TR / 2 and nxt.get("transition", "cut") != "cut" and nxt["t0"] < end_t:
                p = 0.5 - (nxt["t0"] - t) / TR
                a = blend(a, shot_frame(nxt, t, i), p, nxt.get("transition"), t)
            fr = grade(a, i)
            # light leak on 'leak' transitions and a soft flash on the drop
            for s in seq[1:]:
                if s.get("transition") == "leak" and abs(t - s["t0"]) < 0.45:
                    fr = 1 - (1 - fr) * (1 - light_leak(t, 0.55 * (1 - abs(t - s["t0"]) / 0.45)))
            if abs(t - drop) < 0.1: fr = fr + (1 - fr) * 0.5 * (1 - abs(t - drop) / 0.1)
            # text
            if t < drop:
                lines, _ = word_reveal(hook_lines, TEXT_Y, 66, 36, t, 0.0, max(0.06, min(0.18, drop * 0.55 / max(1, len(" ".join(hl).split())))))
                if lines: fr = over(fr, text_layer(lines, TEXT_Y, 66, 36, True))
                if hook.get("credit"): fr = over(fr, credit_layer(hook["credit"]))
            else:
                for lines, t0, t1 in caps:
                    if t0 <= t < t1:
                        nw = len(" ".join(x[1] for x in lines).split())
                        shown, _ = word_reveal(lines, TEXT_Y, 62, 34, t, t0, min(beat / 2, 0.9 / max(1, nw)))
                        fade = min(1, (t1 - t) / 0.25)
                        if shown: fr = over(fr, text_layer(shown, TEXT_Y, 62, 34, False), fade)
                if cur.get("credit"): fr = over(fr, credit_layer(cur["credit"]))
            fr = over(fr, brand, min(1, t / 0.4) * 0.97)
        img = (np.clip(fr, 0, 1) * 255).astype(np.uint8)
        if thumb and abs(t - thumb_t) < 0.5 / FPS: Image.fromarray(img).save(thumb, quality=90)
        ff.stdin.write(img.tobytes())
    ff.stdin.close(); ff.wait(); os.remove(wav)
    if ff.returncode: sys.exit("ffmpeg failed")
    return {"duration": round(dur, 2), "beat": round(beat, 3), "drop": round(drop, 2), "shots": len(shots)}


def blend(a, b, p, kind, t):
    """Transition from frame a to frame b, p from 0 to 1 across the cut."""
    p = min(1, max(0, p)); e = p * p * (3 - 2 * p)
    if kind == "whip":
        shift = int((e - 0.5) * W * 0.9)
        acc = np.zeros_like(a)
        src = a if p < 0.5 else b
        spread = W * 0.12 * (1 - abs(e - 0.5) * 2) + 4
        for k in range(12):   # directional motion blur, strongest at the cut
            acc += np.roll(src, shift + int((k - 5.5) / 5.5 * spread), 1)
        return acc / 12
    if kind == "zoom":
        src = a if p < 0.5 else b
        z = 1 + 0.25 * (1 - abs(e - 0.5) * 2)
        img = Image.fromarray((np.clip(src, 0, 1) * 255).astype(np.uint8))
        acc = np.zeros_like(a)
        for k in range(5):   # radial zoom blur
            zz = 1 + (z - 1) * (k + 1) / 5; cw, ch = W / zz, H / zz
            acc += np.asarray(img.resize((W, H), Image.BILINEAR, box=((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2)), np.float32) / 255
        return acc / 5
    return a * (1 - e) + b * e   # fade / leak


if __name__ == "__main__":
    args = sys.argv[1:]
    thumb = None
    if "--thumb" in args:
        i = args.index("--thumb"); thumb = args[i + 1]; del args[i:i + 2]
    print(json.dumps(render(json.load(open(args[0])), args[1], thumb)))
