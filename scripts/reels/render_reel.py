"""AP Villas reels engine: renderer (v4, finished-quality cinematic edit).

Turns a reel spec (from plan.py) into a 1080x1920 H.264 MP4.

What it does, in order of what the viewer notices:
  - Text you can read: every title stays fully on screen for at least 3 s (longer for longer lines), one title at a
    time, on its own timeline that does not depend on the cuts. Large serif titles, one *gold key word*, a small
    spaced label above, lines rise in one after another and fade out, with a soft local shadow behind them.
  - Layouts, not just zooms: full-screen camera moves towards each photo's focal point, framed "editorial" cards
    over a blurred copy, stacked three-photo and split two-photo layouts that slide in on the beat.
  - Light: film grade (filmic curve, warm highlights), bloom on lamps and windows, drifting golden bokeh on night and
    temple shots, light leaks, grain and vignette.
  - Rhythm: cuts on the music's beats, slower holds (2-4 beats) with quick bursts only where the spec asks, motion-blur
    whip pans, zoom-blur and crossfades; a flash and a short camera shake on the drop; whooshes under the transitions.
  - Brand: logo, WhatsApp number and website on every reel (owner request 27 Dec 2026), small through the reel and on
    an animated closing card. Number and site come from content/business-facts.json, never from the spec.

usage: python scripts/reels/render_reel.py SPEC.json OUT.mp4 [--thumb OUT.jpg] [--report OUT.json]

Spec (paths relative to the repo root):
  music, beats_from?, mute_music?, drop_at?, max_seconds?
  hook      {photo, lines: [title, small line?], label?, credit?, particles?}
  shots     [{photo, photos?: [p2, p3], layout?: full|frame|stack|split, move?, transition?, credit?, particles?}]
  captions  [{text (may hold one *gold word*), sub?, shots: [first, last]}]
  endcard   {tag, cta, seconds}
  beats_per_shot  cycled over the shots (default [4, 2, 2, 4, 2, 4])
"""
import json, math, os, subprocess, sys, tempfile
import numpy as np, librosa, soundfile as sf
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, FPS = 1080, 1920, 30
GOLD = (222, 186, 104); GOLD_D = (170, 132, 52); GREEN = (24, 66, 48); WHITE = (255, 255, 255); CREAM = (250, 247, 240)
TEXT_TOP = 400          # titles sit in the upper third, clear of the apps' own buttons at the top
BRAND_Y = 1340          # brand line sits above the caption/username area Reels and Shorts draw at the bottom
MIN_TEXT = 3.0          # seconds a title is fully readable, at least
FACTS = json.load(open(os.path.join(ROOT, "content", "business-facts.json")))["business"]
PHONE = FACTS["whatsapp_number"]
SITE = FACTS["website"].replace("https://", "").replace("www.", "").rstrip("/")
NAME = FACTS["name"]


def rp(p): return p if os.path.isabs(p) else os.path.join(ROOT, p)


def site_font(name):
    out = os.path.join(tempfile.gettempdir(), "apv-" + name + ".ttf")
    if not os.path.exists(out):
        from fontTools.ttLib import TTFont
        f = TTFont(os.path.join(ROOT, "assets", "fonts", name + ".woff2")); f.flavor = None; f.save(out)
    return out


SERIF, SANS, ITALIC = site_font("cormorant-garamond-latin"), site_font("hanken-grotesk-latin"), site_font("newsreader-italic-latin")
_fonts = {}
def font(path, size, wght):
    k = (path, size, wght)
    if k not in _fonts:
        f = ImageFont.truetype(path, size)
        try: f.set_variation_by_axes([wght])
        except Exception: pass
        _fonts[k] = f
    return _fonts[k]


def ease(x): x = min(1, max(0, x)); return 1 - (1 - x) ** 3
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)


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
    cands = sorted({round(bt[0] - k * beat, 3) for k in range(12) if bt[0] - k * beat > 1.8} | {b for b in bt if 1.8 <= b < 7})
    drop = max(cands, key=lambda t: loud(t, t + 0.4) / max(1e-4, loud(t - 0.8, t - 0.05))) if cands else max(bt[0], 2.0)
    if drop_at:
        near = min(bt, key=lambda b: abs(b - drop_at)); drop = near if abs(near - drop_at) < beat * 0.3 else drop_at
    early = [drop + k * beat for k in range(1, 20) if drop + k * beat < bt[0] - beat * 0.5]
    grid = [drop] + early + [b for b in bt if b > (early[-1] if early else drop) + beat * 0.5]
    return grid, beat, drop, len(y) / sr


# ------------------------------------------------------------------ images
def load(path):
    return ImageEnhance.Sharpness(ImageOps.exif_transpose(Image.open(rp(path))).convert("RGB")).enhance(1.12)


def focal_point(im):
    a = np.asarray(im.convert("L").resize((96, max(1, int(96 * im.height / im.width)))), np.float32) / 255
    gy, gx = np.gradient(a); e = np.hypot(gx, gy) * (0.4 + a)
    e[:, :6] = 0; e[:, -6:] = 0; e[:4] = 0; e[-4:] = 0
    ys, xs = np.mgrid[0:e.shape[0], 0:e.shape[1]]; s = e.sum() or 1
    fx, fy = (xs * e).sum() / s / e.shape[1], (ys * e).sum() / s / e.shape[0]
    return 0.5 + (fx - 0.5) * 0.7, 0.5 + (fy - 0.5) * 0.7


def blurred_bg(im, w, h, dark=0.45):
    s = max(w / im.width, h / im.height)
    bg = im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS)
    bg = bg.crop(((bg.width - w) // 2, (bg.height - h) // 2, (bg.width - w) // 2 + w, (bg.height - h) // 2 + h))
    return ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(42))).enhance(dark)


def prep_full(path, scale=1.18):
    im = load(path)
    if im.width > im.height * 0.9:   # landscape: photo full width over a blurred copy (no soft 9:16 crop)
        cw, ch = int(W * scale), int(H * scale)
        bg = blurred_bg(im, cw, ch, 0.5)
        fw = int(cw * 0.98); fg = im.resize((fw, int(im.height * fw / im.width)), Image.LANCZOS)
        bg.paste(fg, ((cw - fw) // 2, (ch - fg.height) // 2 + int(ch * 0.04)))
        return bg, (0.5, 0.5)
    s = max(W * scale / im.width, H * scale / im.height)
    return im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS), focal_point(im)


MOVES = {"push": (1.0, 1.10, 0, 0), "pull": (1.10, 1.0, 0, 0), "drift_left": (1.06, 1.08, 1, 0), "drift_right": (1.06, 1.08, -1, 0), "rise": (1.06, 1.08, 0, 1)}


def ken_burns(big, focus, move, prog, t, punch=0.0):
    bw, bh = big.size; fx, fy = focus
    z0, z1, px, py = MOVES.get(move, MOVES["push"])
    e = 1 - (1 - prog) ** 2.2
    z = (z0 + (z1 - z0) * e) * (1 + punch)
    m = min(bw / W, bh / H) / 1.18
    cw, ch = W * m / z, H * m / z
    cx = bw * (0.5 + (fx - 0.5) * e) + px * (e - 0.5) * (bw - cw) * 0.5 + math.sin(t * 1.3) * bw * 0.002
    cy = bh * (0.5 + (fy - 0.5) * e) + py * (e - 0.5) * (bh - ch) * 0.5 + math.cos(t * 1.1) * bh * 0.002
    cx = min(max(cx, cw / 2), bw - cw / 2); cy = min(max(cy, ch / 2), bh - ch / 2)
    return np.asarray(big.resize((W, H), Image.BICUBIC, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)), np.float32) / 255


class ClipReader:
    """Streams a video clip as 1080x1920 frames (cover-cropped, 30 fps), forward only."""
    def __init__(self, path, start=0.0, speed=1.0):
        vf = f"setpts={1 / speed:.4f}*PTS,scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},fps={FPS}"
        self.p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-ss", f"{start:.2f}", "-i", rp(path), "-an", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                                  stdout=subprocess.PIPE)
        self.idx, self.cur = -1, None
    def frame(self, ct):
        want = int(ct * FPS)
        while self.idx < want:
            buf = self.p.stdout.read(W * H * 3)
            if len(buf) < W * H * 3: break          # clip ended: hold its last frame
            self.cur = np.frombuffer(buf, np.uint8).reshape(H, W, 3); self.idx += 1
        return self.cur.astype(np.float32) / 255 if self.cur is not None else np.zeros((H, W, 3), np.float32)


class Shot:
    """One slot on the timeline, drawn with its layout."""
    def __init__(self, s):
        self.s = s; self.layout = "video" if s.get("video") else s.get("layout", "full"); self.move = s.get("move", "push")
        self.t0 = s["t0"]; self.t1 = s["t1"]
        if self.layout == "video":
            self.reader = ClipReader(s["video"], float(s.get("clip_start", 0)), float(s.get("speed", 0.85)))
        elif self.layout == "full":
            self.big, self.focus = prep_full(s["photo"])
        elif self.layout == "frame":
            im = load(s["photo"]); self.bg = np.asarray(blurred_bg(im, W, H, 0.42), np.float32) / 255
            cw = 860 if im.height >= im.width else 940
            ch = int(cw * im.height / im.width); ch = min(ch, 1250);
            inner = ImageOps.fit(im, (cw, ch), Image.LANCZOS, centering=focal_point(im))
            card = Image.new("RGB", (cw + 36, ch + 36), CREAM); card.paste(inner, (18, 18))
            self.card = card
        else:   # stack (3 photos) or split (2 photos)
            n = 3 if self.layout == "stack" else 2
            paths = ([s["photo"]] + list(s.get("photos") or []))[:n]
            while len(paths) < n: paths.append(paths[-1])
            gap = 14; ph = (H - gap * (n + 1)) // n
            self.tiles = [np.asarray(ImageOps.fit(load(p), (W - 2 * gap, ph), Image.LANCZOS, centering=focal_point(load(p))), np.float32) / 255 for p in paths]
            self.gap, self.ph = gap, ph
            self.bg = np.asarray(blurred_bg(load(paths[0]), W, H, 0.35), np.float32) / 255

    def frame(self, t, beats, punch):
        prog = min(1, max(0, (t - self.t0) / max(0.01, self.t1 - self.t0)))
        if self.layout == "video":
            a = self.reader.frame(max(0.0, t - self.t0 + 0.2))
            if punch:
                z = 1 + punch; cw, ch = W / z, H / z
                a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR, box=((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2)), np.float32) / 255
            return a
        if self.layout == "full":
            return ken_burns(self.big, self.focus, self.move, prog, t, punch)
        if self.layout == "frame":
            a = self.bg.copy()
            e = ease((t - self.t0) / 0.6)
            z = 0.94 + 0.06 * e + 0.03 * prog
            ang = (-2.2 if hash(self.s["photo"]) % 2 else 2.2) * (1 - 0.6 * prog)
            card = self.card.resize((int(self.card.width * z), int(self.card.height * z)), Image.BICUBIC).rotate(ang, Image.BICUBIC, expand=True, fillcolor=(0, 0, 0, 0)) if False else None
            c = self.card.convert("RGBA").resize((int(self.card.width * z), int(self.card.height * z)), Image.BICUBIC).rotate(ang, Image.BICUBIC, expand=True)
            sh = Image.new("RGBA", (c.width + 80, c.height + 80), (0, 0, 0, 0)); sh.paste((0, 0, 0, 150), (40, 52), c.getchannel("A"))
            sh = sh.filter(ImageFilter.GaussianBlur(24))
            base = Image.fromarray((a * 255).astype(np.uint8)).convert("RGBA")
            x = (W - c.width) // 2; y = (H - c.height) // 2 + int((1 - e) * 120) + 30
            base.alpha_composite(sh, (max(0, x - 40), max(0, y - 40))); base.alpha_composite(c, (x, y))
            return np.asarray(base.convert("RGB"), np.float32) / 255
        # stack / split: tiles slide in one per beat, then drift slowly
        a = self.bg.copy()
        half = beats[1] - beats[0] if len(beats) > 1 else 0.6
        for i, tile in enumerate(self.tiles):
            ti = self.t0 + i * min(0.3, half / 2)   # all tiles in within the first beat
            e = 1.0 if i == 0 else ease((t - ti) / 0.4)   # the first tile is there from the cut, never an empty frame
            if e <= 0: continue
            y = self.gap + i * (self.ph + self.gap)
            dx = int((1 - e) * W * (1 if i % 2 == 0 else -1))
            drift = int(prog * 18 * (1 if i % 2 else -1))
            x0 = max(0, self.gap + dx + drift); x1 = min(W, self.gap + dx + drift + tile.shape[1])
            if x1 <= x0: continue
            sx0 = x0 - (self.gap + dx + drift)
            a[y:y + self.ph, x0:x1] = tile[:, sx0:sx0 + (x1 - x0)]
        return a


# ------------------------------------------------------------------ film look and light
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIGNETTE = (1 - 0.40 * (((_xx - W / 2) / (W * 0.62)) ** 2 + ((_yy - H * 0.48) / (H * 0.62)) ** 2) ** 1.3).clip(0.35, 1)[..., None]
SHADE = (1 - 0.55 * np.clip((_yy - H * 0.60) / (H * 0.40), 0, 1) ** 1.5)[..., None]
del _yy, _xx
_rng = np.random.default_rng(3)
GRAIN = [(_rng.standard_normal((H // 2, W // 2)).astype(np.float32) * 0.016) for _ in range(6)]


def grade(a, i):
    a = np.clip(a, 0, 1)
    a = a * a * (3 - 2 * a) * 0.35 + a * 0.65
    lum = a.mean(2, keepdims=True)
    warm = np.array([1.045, 1.0, 0.93], np.float32); cool = np.array([0.95, 1.0, 1.04], np.float32)
    a = a * (cool + (warm - cool) * lum); a = lum + (a - lum) * 1.08
    small = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((W // 4, H // 4), Image.BILINEAR)
    hi = np.asarray(small, np.float32) / 255; hi = np.clip((hi - 0.72) / 0.28, 0, 1) * hi
    glow = np.asarray(Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)).resize((W, H), Image.BILINEAR), np.float32) / 255
    a = 1 - (1 - a) * (1 - glow * np.array([1.0, 0.85, 0.6], np.float32) * 0.55)
    a = a * VIGNETTE * SHADE
    return np.clip(a + np.repeat(np.repeat(GRAIN[i % 6], 2, 0), 2, 1)[..., None], 0, 1)


class Bokeh:
    """Drifting golden bokeh (lamp light), drawn small and scaled up; screen-blended."""
    def __init__(self, n=26, seed=5):
        r = np.random.default_rng(seed)
        # small, sparse sparks of lamp light (big soft discs read as dust on the lens)
        self.p = [dict(x=r.random(), y=r.random(), s=r.uniform(1.6, 5.5), vx=r.uniform(-0.004, 0.004), vy=r.uniform(-0.022, -0.006), ph=r.random() * 6, b=r.uniform(0.4, 1.0)) for _ in range(n)]
        self.cache = {}
    def layer(self, t, strength):
        k = round(t * 15) / 15
        if k not in self.cache:
            w, h = W // 4, H // 4
            im = Image.new("L", (w, h), 0); d = ImageDraw.Draw(im)
            for q in self.p:
                x = ((q["x"] + q["vx"] * k) % 1) * w; y = ((q["y"] + q["vy"] * k) % 1) * h
                a = int(255 * q["b"] * (0.6 + 0.4 * math.sin(k * 1.7 + q["ph"])))
                r = q["s"] / 4 * 2.2
                d.ellipse((x - r, y - r, x + r, y + r), fill=a)
            im = im.filter(ImageFilter.GaussianBlur(1.1)).resize((W, H), Image.BILINEAR)
            g = np.asarray(im, np.float32)[..., None] / 255 * np.array([1.0, 0.78, 0.42], np.float32)
            if len(self.cache) > 4: self.cache.clear()
            self.cache[k] = g
        return self.cache[k] * strength


def light_leak(t, strength):
    x = np.linspace(0, 1, W, dtype=np.float32)[None, :]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    cx = 0.1 + 0.8 * ((t * 0.9) % 1)
    blob = np.exp(-(((x - cx) / 0.33) ** 2 + ((y - 0.32) / 0.48) ** 2))
    return blob[..., None] * np.array([1.0, 0.6, 0.24], np.float32) * strength


def screen(a, b): return 1 - (1 - a) * (1 - b)


# ------------------------------------------------------------------ titles
def parse_gold(txt):
    """'Ujjain *evenings*, slow' -> [('Ujjain', False), ('evenings,', True), ('slow', False)]"""
    out, gold = [], False
    for w in txt.split():
        st, en = w.startswith("*"), w.rstrip(",.!?;:").endswith("*")
        clean = w.replace("*", "")
        out.append((clean, gold or st)); gold = (gold or st) and not en
    return out


class Title:
    """A title block: small spaced label, large serif lines with one gold italic word. Rendered once per line."""
    def __init__(self, text, sub=None, size=88, top=TEXT_TOP):
        self.lines = []   # (rgba premultiplied, alpha, y)
        f_big, f_gold, f_lab = font(SERIF, size, 640), font(ITALIC, int(size * 0.92), 430), font(SANS, 30, 650)
        meas = ImageDraw.Draw(Image.new("RGB", (1, 1)))
        y = top
        if sub:
            lab = " ".join(sub.upper())   # letter-spaced label
            lab = sub.upper()
            tw = meas.textlength(lab, font=f_lab) + len(lab) * 4
            img = Image.new("RGBA", (W, 60), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
            x = (W - tw) / 2
            for ch in lab:
                d.text((x, 10), ch, font=f_lab, fill=GOLD + (255,)); x += meas.textlength(ch, font=f_lab) + 4
            d.line(((W - tw) / 2 - 70, 30, (W - tw) / 2 - 20, 30), fill=GOLD + (220,), width=2)
            d.line(((W + tw) / 2 + 20, 30, (W + tw) / 2 + 70, 30), fill=GOLD + (220,), width=2)
            self.lines.append((img, y)); y += 70
        words = parse_gold(text); rows, cur = [], []
        def width(ws): return sum(meas.textlength(w + " ", font=f_gold if g else f_big) for w, g in ws)
        for w in words:
            if cur and width(cur + [w]) > W - 190: rows.append(cur); cur = [w]
            else: cur.append(w)
        if cur: rows.append(cur)
        for r in rows:
            img = Image.new("RGBA", (W, int(size * 1.35)), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
            x = (W - width(r) + meas.textlength(" ", font=f_big)) / 2
            for w, g in r:
                f = f_gold if g else f_big
                d.text((x, int(size * 1.0)), w, font=f, fill=(GOLD if g else WHITE) + (255,), anchor="ls"); x += meas.textlength(w + " ", font=f)
            self.lines.append((img, y)); y += int(size * 1.12)
        self.bottom = y
        # one soft shadow for the whole block (wide glow + tight drop)
        block = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for img, yy in self.lines: block.alpha_composite(img, (0, yy))
        a = block.getchannel("A")
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); glow.putalpha(a.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * 0.62)))
        tight = Image.new("RGBA", (W, H), (0, 0, 0, 0)); tight.putalpha(a.filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * 0.85)))
        tight = Image.fromarray(np.roll(np.asarray(tight), 3, 0))
        self.shadow = self._pm(Image.alpha_composite(glow, tight))
        self.pm = [(self._pm(img), yy) for img, yy in self.lines]

    @staticmethod
    def _pm(img):
        a = np.asarray(img, np.float32) / 255
        return a[..., :3] * a[..., 3:4], a[..., 3:4]

    def draw(self, fr, t, t_in, t_out):
        """Lines rise in one after another (0.12 s apart), all fully shown within 0.6 s; fade out over 0.35 s."""
        out_a = min(1, max(0, (t_out - t) / 0.35))
        if out_a <= 0 or t < t_in: return fr
        sh_rgb, sh_a = self.shadow
        sa = out_a * ease((t - t_in) / 0.4)
        y0 = min(yy for _, yy in self.pm); y1 = self.bottom + 60
        fr[y0 - 60:y1] = fr[y0 - 60:y1] * (1 - sh_a[y0 - 60:y1] * sa)
        for k, ((rgb, a), yy) in enumerate(self.pm):
            e = ease((t - t_in - 0.12 * k) / 0.45)
            if e <= 0: continue
            dy = int((1 - e) * 34); al = e * out_a
            h_ = rgb.shape[0]; ys, ye = yy + dy, yy + dy + h_
            fr[ys:ye] = fr[ys:ye] * (1 - a * al) + rgb * al
        return fr


def brand_layer():
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    em = Image.open(os.path.join(ROOT, "assets", "brand", "logo-emblem.png")).convert("RGBA")
    em = em.resize((62, int(em.height * 62 / em.width)), Image.LANCZOS)
    f1, f2 = font(SERIF, 44, 620), font(SANS, 30, 620)
    l1, l2 = NAME, f"WhatsApp {PHONE}   ·   {SITE}"
    w1, w2 = d.textlength(l1, font=f1), d.textlength(l2, font=f2)
    x0 = (W - (em.width + 16 + w1)) / 2
    lay.alpha_composite(em, (int(x0), BRAND_Y + 2))
    d.text((x0 + em.width + 16, BRAND_Y + 8), l1, font=f1, fill=WHITE + (255,))
    d.line(((W - w2) / 2, BRAND_Y + 70, (W + w2) / 2, BRAND_Y + 70), fill=GOLD + (140,), width=1)
    d.text(((W - w2) / 2, BRAND_Y + 80), l2, font=f2, fill=(240, 230, 205, 255))
    a = lay.getchannel("A")
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sh.putalpha(a.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.7)))
    return Title._pm(Image.alpha_composite(sh, lay))


def over(fr, layer, alpha=1.0):
    rgb, a = layer
    return fr * (1 - a * alpha) + rgb * alpha


# ------------------------------------------------------------------ closing card
class EndCard:
    def __init__(self, ec, last_photo):
        self.bg = np.asarray(blurred_bg(load(last_photo), W, H, 0.38), np.float32) / 255
        logo = Image.open(os.path.join(ROOT, "assets", "brand", "logo-full.png")).convert("RGBA")
        self.logo = logo.resize((640, int(logo.height * 640 / logo.width)), Image.LANCZOS)
        pw, ph = 900, 90 + self.logo.height + 40 + 400 + 230; self.pw, self.ph = pw, ph
        panel = Image.new("RGBA", (pw, ph), (0, 0, 0, 0)); d = ImageDraw.Draw(panel)
        d.rounded_rectangle((0, 0, pw - 1, ph - 1), 46, fill=CREAM + (250,), outline=GOLD + (255,), width=3)
        d.rounded_rectangle((14, 14, pw - 15, ph - 15), 36, outline=GOLD + (120,), width=1)
        self.panel = panel
        self.rows = []
        y = 90 + self.logo.height + 40
        items = [(ec.get("tag", "Where devotion feels at home"), font(ITALIC, 54, 400), GREEN, None),
                 (ec.get("cta", "Book direct on WhatsApp"), font(SANS, 42, 640), WHITE, GREEN),
                 (PHONE, font(SANS, 74, 720), GREEN, None), (SITE, font(SANS, 44, 620), GOLD_D, None)]
        gaps = [0, 120, 150, 130]
        for (txt, f, col, pill), g in zip(items, gaps):
            y += g
            img = Image.new("RGBA", (pw, 130), (0, 0, 0, 0)); dd = ImageDraw.Draw(img)
            tw = dd.textlength(txt, font=f)
            if pill: dd.rounded_rectangle(((pw - tw) / 2 - 48, 8, (pw + tw) / 2 + 48, 108), 50, fill=pill + (255,))
            dd.text(((pw - tw) / 2, 28 if pill else 10), txt, font=f, fill=col + (255,))
            self.rows.append((img, y))
        self.bokeh = Bokeh(40, 9)

    def frame(self, t, t0):
        p = t - t0
        fr = self.bg.copy()
        fr = screen(fr, self.bokeh.layer(t, 0.55))
        base = Image.fromarray((np.clip(fr, 0, 1) * 255).astype(np.uint8)).convert("RGBA")
        e = ease(p / 0.7)
        panel = self.panel.copy()
        lz = 0.85 + 0.15 * ease((p - 0.15) / 0.8)
        lg = self.logo.resize((int(self.logo.width * lz), int(self.logo.height * lz)), Image.BICUBIC)
        la = ease((p - 0.15) / 0.6)
        if la > 0:
            lg2 = lg.copy(); lg2.putalpha(lg.getchannel("A").point(lambda v: int(v * la)))
            panel.alpha_composite(lg2, ((self.pw - lg.width) // 2, 90 + (self.logo.height - lg.height) // 2))
        dl = int(self.pw * 0.24 * ease((p - 0.5) / 0.5))
        if dl > 0: ImageDraw.Draw(panel).line((self.pw / 2 - dl, 90 + self.logo.height + 26, self.pw / 2 + dl, 90 + self.logo.height + 26), fill=GOLD + (255,), width=3)
        for k, (img, y) in enumerate(self.rows):
            ra = ease((p - 0.55 - 0.18 * k) / 0.45)
            if ra <= 0: continue
            im2 = img.copy(); im2.putalpha(img.getchannel("A").point(lambda v: int(v * ra)))
            panel.alpha_composite(im2, (0, y + int((1 - ra) * 24)))
        pa = panel.getchannel("A").point(lambda v: int(v * e)); panel.putalpha(pa)
        sh = Image.new("RGBA", (self.pw + 120, self.ph + 120), (0, 0, 0, 0)); sh.paste((0, 0, 0, int(160 * e)), (60, 80), self.panel.getchannel("A"))
        x = (W - self.pw) // 2; y = (H - self.ph) // 2 - 60 + int((1 - e) * 90)
        base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(30)), (x - 60, y - 60)); base.alpha_composite(panel, (x, y))
        return np.asarray(base.convert("RGB"), np.float32) / 255


# ------------------------------------------------------------------ sound design
def whoosh(dur, sr, seed):
    r = np.random.default_rng(seed); n = int(dur * sr); t = np.arange(n) / sr
    k = 1 << int(np.ceil(np.log2(n)))
    X = np.fft.rfft(r.standard_normal(n), k); f = np.fft.rfftfreq(k, 1 / sr)
    X *= np.exp(-((np.log(f + 1) - np.log(2200)) ** 2) / 1.3)
    x = np.fft.irfft(X, k)[:n] * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2.5
    return x / (np.abs(x).max() + 1e-9)


def mix_audio(music, sfx, dur, mute, out):
    sr = 48000; n = int(dur * sr); mix = np.zeros((n, 2), np.float32)
    if not mute:
        y, _ = librosa.load(music, sr=sr, mono=False)
        y = np.stack([y, y], 1) if y.ndim == 1 else y.T
        m = min(n, len(y)); mix[:m] = y[:m]
        fo = int(1.0 * sr); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
    for k, (tt, kind) in enumerate(sfx):
        w = whoosh(0.55 if kind == "whip" else 0.85, sr, k) * (0.2 if kind == "whip" else 0.15)
        i = int(max(0, tt - (0.3 if kind == "whip" else 0.55)) * sr); seg = w[:max(0, n - i)]
        pan = 0.5 + 0.4 * math.sin(k * 2.1)
        mix[i:i + len(seg), 0] += seg * (1 - pan) * 1.4; mix[i:i + len(seg), 1] += seg * pan * 1.4
    pk = np.abs(mix).max()
    if pk > 0.98: mix *= 0.98 / pk
    sf.write(out, mix, sr)


def blend(a, b, p, kind):
    p = min(1, max(0, p)); e = smooth(p)
    if kind == "whip":
        src = a if p < 0.5 else b; shift = int((e - 0.5) * W * 0.9)
        spread = W * 0.12 * (1 - abs(e - 0.5) * 2) + 4
        return sum(np.roll(src, shift + int((k - 5.5) / 5.5 * spread), 1) for k in range(12)) / 12
    if kind == "zoom":
        src = a if p < 0.5 else b; z = 1 + 0.25 * (1 - abs(e - 0.5) * 2)
        img = Image.fromarray((np.clip(src, 0, 1) * 255).astype(np.uint8)); acc = np.zeros_like(a)
        for k in range(5):
            zz = 1 + (z - 1) * (k + 1) / 5; cw, ch = W / zz, H / zz
            acc += np.asarray(img.resize((W, H), Image.BILINEAR, box=((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2)), np.float32) / 255
        return acc / 5
    return a * (1 - e) + b * e


# ------------------------------------------------------------------ timeline
def reading(c): return max(MIN_TEXT, 1.2 + 0.34 * len(c["text"].split()) + (0.4 if c.get("sub") else 0))


def timeline(spec, grid, beat, drop, end_t):
    """Captions first, then the shots inside each caption's own time, cut on the beat: a caption always plays over its own photos.

    Returns (slots, caption times, end of the hook title). Shots marked stand_in (no photo of that place) are left out when the caption has another."""
    hl = spec["hook"].get("lines") or []
    hook_end = max(drop + beat * 2, 0.3 + max(MIN_TEXT, 1.2 + 0.33 * len(" ".join(hl).split())))
    first = hook_end + 0.25 + (MIN_TEXT + 0.15 if len(hl) > 1 and len((hl[0] + hl[1]).split()) > 9 else 0)
    caps, shots = spec.get("captions", []), spec["shots"]
    needs = [reading(c) for c in caps]
    while caps and first + sum(needs) + 0.25 * (len(caps) - 1) > end_t - 0.1:
        print(f"title skipped (no room to read it): {caps[-1]['text']!r}"); caps = caps[:-1]; needs = needs[:-1]
    if not caps: caps, needs = [], []
    slack = (end_t - 0.15 - first - sum(needs) - 0.25 * max(0, len(caps) - 1)) / max(1, len(caps))
    times, t = [], first
    for n in needs: times.append((t, t + n + slack)); t += n + slack + 0.25
    groups = [c.get("group") or [c["shots"][0], len(shots)] for c in caps] or [[0, len(shots)]]
    edges = [drop] + [a - 0.15 for a, _ in times[1:]] + [end_t]
    slots = []
    for (a, b), t0, t1 in zip(groups, edges, edges[1:]):
        mine = [x for x in shots[a:b] if not x.get("stand_in")] or shots[a:b] or shots[-1:]
        fit = max(1, int((t1 - t0) / max(1.4, beat * 2)))
        mine = mine[:fit]
        weights = [2 if x.get("layout") == "stack" else 1 for x in mine]
        cuts = [t0]
        for i in range(1, len(mine)):
            want = t0 + (t1 - t0) * sum(weights[:i]) / sum(weights)
            near = min(grid, key=lambda g: abs(g - want))
            cuts.append(near if abs(near - want) <= beat / 2 + 0.01 and near - cuts[-1] > 0.8 and t1 - near > 0.8 else want)
        cuts.append(t1)
        slots += [dict(x, t0=c0, t1=c1) for x, c0, c1 in zip(mine, cuts, cuts[1:])]
    return slots, times, hook_end


# ------------------------------------------------------------------ main
def render(spec, out, thumb=None, report=None):
    music = rp(spec["music"])
    grid, beat, drop, dur = beat_grid(rp(spec.get("beats_from") or music), None if spec.get("beats_from") else spec.get("drop_at"))
    if not spec.get("mute_music"): dur = min(dur, librosa.get_duration(path=music))
    dur = min(dur, float(spec.get("max_seconds", 45)))
    ec = spec["endcard"]; end_t = dur - max(3.5, ec.get("seconds", 3.5))

    slots, times, hook_end = timeline(spec, grid, beat, drop, end_t)
    hook = spec["hook"]
    seq = [Shot(dict(photo=hook.get("photo"), video=hook.get("video"), layout="full", move="push", t0=0.0, t1=drop, particles=hook.get("particles", True), credit=hook.get("credit")))] + [Shot(s) for s in slots]

    # ---- text timeline: one title at a time, each fully readable >= MIN_TEXT s
    titles = []
    hl = hook.get("lines") or []
    titles.append((Title(hl[0], hook.get("label"), size=96, top=TEXT_TOP) if hl else None, 0.0, hook_end))
    if len(hl) > 1:
        titles[-1] = (Title(hl[0] + " " + hl[1] if len((hl[0] + hl[1]).split()) <= 9 else hl[0], hook.get("label"), size=96), 0.0, hook_end)
        if len((hl[0] + hl[1]).split()) > 9: titles.append((Title(hl[1], None, size=80), hook_end + 0.15, None))
    for c, (start, stop) in zip(spec.get("captions", []), times): titles.append((Title(c["text"], c.get("sub"), size=84), start, stop))
    # second hook line placed after the hook title, if it was split off
    fixed, prev_end = [], 0
    for ti, t0, t1 in titles:
        if t1 is None: t1 = t0 + MIN_TEXT
        fixed.append((ti, t0, t1)); prev_end = t1
    titles = [x for x in fixed if x[0] is not None]
    # stretch each title towards the next one (so text never flashes), never into the end card
    for k in range(len(titles)):
        nxt = titles[k + 1][1] - 0.2 if k + 1 < len(titles) else end_t - 0.15
        ti, t0, t1 = titles[k]; titles[k] = (ti, t0, max(t1, min(nxt, t0 + 6.0)))
    track = [{"text": "", "from": round(t0, 2), "to": round(t1, 2), "readable": round(t1 - t0 - 0.6, 2)} for _, t0, t1 in titles]
    print("titles:", ", ".join(f"{x['from']}-{x['to']}s" for x in track), f"| shots {len(slots)}, drop {drop:.2f}s, end card {end_t:.2f}s")

    last_photo = next((x["photo"] for x in reversed(slots) if x.get("photo")), hook.get("photo"))
    brand = brand_layer(); bokeh = Bokeh(); endc = EndCard(ec, last_photo)
    credit_cache = {}
    def credit(txt):
        if txt not in credit_cache:
            lay = Image.new("RGBA", (W, H)); ImageDraw.Draw(lay).text((W - 40, BRAND_Y - 30), txt, font=font(SANS, 21, 450), fill=(255, 255, 255, 150), anchor="ra")
            credit_cache[txt] = Title._pm(lay)
        return credit_cache[txt]

    sfx = [(s["t0"], s.get("transition")) for s in slots[1:] if s.get("transition") in ("whip", "zoom")] + [(end_t, "zoom"), (drop, "zoom")]
    wav = out + ".audio.wav"; mix_audio(music, sfx, dur, spec.get("mute_music"), wav)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
                           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "4500k", "-bufsize", "9000k", "-tune", "film",
                           "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1", "-g", str(FPS), "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
                           "-movflags", "+faststart", "-t", f"{dur:.3f}", out], stdin=subprocess.PIPE)
    beats = np.array(grid); TR = 0.34
    thumb_t = min(1.4, drop * 0.7)
    for i in range(int(dur * FPS)):
        t = i / FPS
        k = int(np.searchsorted(beats, t, side="right") - 1); since = t - beats[k] if k >= 0 else 9
        punch = 0.012 * math.exp(-since / 0.12) if t >= drop else 0
        if t >= end_t:
            fr = endc.frame(t, end_t)
            if t - end_t < TR:
                fr = blend(grade(seq[-1].frame(t, beats, 0), i), fr, (t - end_t) / TR, "zoom")
        else:
            j = max(n for n, s in enumerate(seq) if s.t0 <= t); cur = seq[j]
            a = cur.frame(t, beats, punch)
            tr_in = cur.s.get("transition", "fade") if j > 0 else None
            nxt = seq[j + 1] if j + 1 < len(seq) else None
            if j > 0 and t - cur.t0 < TR / 2 and tr_in != "cut":
                a = blend(seq[j - 1].frame(t, beats, 0), a, 0.5 + (t - cur.t0) / TR, tr_in)
            elif nxt and nxt.t0 - t < TR / 2 and nxt.s.get("transition", "fade") != "cut":
                a = blend(a, nxt.frame(t, beats, 0), 0.5 - (nxt.t0 - t) / TR, nxt.s.get("transition", "fade"))
            if abs(t - drop) < 0.16:   # camera shake on the drop
                sh = int(10 * math.sin(t * 90) * (1 - abs(t - drop) / 0.16)); a = np.roll(a, sh, 0)
            fr = grade(a, i)
            if cur.s.get("particles"): fr = screen(fr, bokeh.layer(t, 0.38))
            for s in seq[1:]:
                if s.s.get("transition") == "leak" and abs(t - s.t0) < 0.5: fr = screen(fr, light_leak(t, 0.55 * (1 - abs(t - s.t0) / 0.5)))
            if abs(t - drop) < 0.1: fr = fr + (1 - fr) * 0.55 * (1 - abs(t - drop) / 0.1)
            for ti, t0, t1 in titles:
                if t0 <= t < t1: fr = ti.draw(fr, t, t0, t1)
            if cur.s.get("credit"): fr = over(fr, credit(cur.s["credit"]))
            fr = over(fr, brand, min(1, t / 0.4))
        img = (np.clip(fr, 0, 1) * 255).astype(np.uint8)
        if thumb and abs(t - thumb_t) < 0.5 / FPS: Image.fromarray(img).save(thumb, quality=90)
        ff.stdin.write(img.tobytes())
    ff.stdin.close(); ff.wait(); os.remove(wav)
    if ff.returncode: sys.exit("ffmpeg failed")
    info = {"duration": round(dur, 2), "beat": round(beat, 3), "drop": round(drop, 2), "shots": len(slots), "end_card": round(end_t, 2), "titles": track}
    if report: json.dump(info, open(report, "w"), indent=1)
    short = [x for x in track if x["readable"] < MIN_TEXT - 0.6]
    if short: print("WARNING: titles shorter than the reading minimum:", short)
    return info


if __name__ == "__main__":
    a = sys.argv[1:]; thumb = report = None
    if "--thumb" in a: i = a.index("--thumb"); thumb = a[i + 1]; del a[i:i + 2]
    if "--report" in a: i = a.index("--report"); report = a[i + 1]; del a[i:i + 2]
    print(json.dumps(render(json.load(open(a[0])), a[1], thumb, report)))
