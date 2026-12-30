"""AP Villas reels engine: turn the writer's script into a render spec, and check it.

usage:
  python scripts/reels/plan.py --check reels/work/script.json            (the writer runs this until it passes)
  python scripts/reels/plan.py reels/work/script.json reels/work/spec.json reels/work/meta.json [--data DATA_DIR]

Checks: banned words and claims (free/complimentary breakfast or shuttle, hype words), caption and hook length,
sources for stories and news, nothing marked TODO. Photo picks: villa photos from content/photo-library.json by tag,
fresh ones first (not used in the last 7 reels); place photos only with licences that allow reuse in ads
(CC0, public domain, CC BY with an on-screen credit; never CC BY-SA, which would put the reel itself under that licence).
"""
import json, os, re, subprocess, sys, datetime as dt
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LIB = json.load(open(os.path.join(ROOT, "content", "photo-library.json")))["photos"]
BANNED = ["nestled", "hidden gem", "look no further", "in today's world", "unforgettable experience", "a must-visit", "must visit",
          "embark on a journey", "boasts", "plethora", "delve", "rest assured", "world-class", "luxury", "5-star", "five star", "best hotel"]
FREE_WORDS = re.compile(r"\b(free|complimentary|no charge|at no cost)\b", re.I)
FORMATS = {"pov_time", "stay_tour", "mahakal_story", "ujjain_update", "guide_tip", "festival_countdown", "mistakes_list", "itinerary_fast"}
NEEDS_SOURCE = {"mahakal_story", "ujjain_update", "guide_tip", "festival_countdown", "mistakes_list", "itinerary_fast"}
MOVES = ["push", "drift_left", "rise", "pull", "drift_right"]
TRANSITIONS = ["leak", "whip", "fade", "cut", "cut", "zoom", "fade", "whip", "cut", "leak", "fade", "cut"]


def reusable(p):
    lic = (p.get("license") or "").upper()
    if p["path"].startswith("villas/"): return True
    if "SA" in lic.replace("CC0", ""): return False
    if lic in ("CC0", "PUBLIC DOMAIN"): return True
    # CC BY needs a correct credit on screen: skip photos whose stored author name was cut short
    return lic.startswith("CC BY ") and "…" not in (p.get("credit") or "…")


def credit(p):
    if p["path"].startswith("villas/") or not p.get("credit"): return None
    who = (p.get("author") or "").strip()
    if who.lower() == "unknown" or (p.get("license") or "").upper() in ("PUBLIC DOMAIN", "CC0"):
        return "Photo: Wikimedia Commons, " + ("public domain" if "PUBLIC" in (p.get("license") or "").upper() else "CC0")
    if who and "…" not in who and len(who) < 40:
        return f"Photo: {who} / Wikimedia Commons, {p.get('license')}"
    return p["credit"]


def check(s):
    errs = []
    for k in ("date", "format", "topic", "hook", "shots", "captions", "youtube", "instagram"):
        if not s.get(k): errs.append(f"missing {k}")
    if s.get("format") not in FORMATS: errs.append(f"format must be one of {sorted(FORMATS)}")
    if s.get("format") in NEEDS_SOURCE and not s.get("sources"): errs.append(f"{s.get('format')} needs at least one source URL")
    hook = s.get("hook") or []
    hook = [h.replace("*", "") for h in hook]
    if hook and len(hook[0].split()) > 11: errs.append("hook line 1 is over 11 words: the first second must read at a glance")
    texts = list(hook) + [c.get("text", "").replace("*", "") for c in s.get("captions", [])] + [c.get("sub", "") for c in s.get("captions", [])]
    if len(s.get("captions", [])) > 4: errs.append("at most 4 captions: each stays on screen 3+ seconds")
    for c in s.get("captions", []):
        if c.get("text", "").count("*") not in (0, 2): errs.append(f"mark exactly one gold word with *asterisks*: {c.get('text')!r}")
        if len(c.get("text", "").replace("*", "").split()) > 11: errs.append(f"caption over 11 words: {c['text']!r}")
        a, b = (c.get("shots") or [0, 0])[:2]
        if not (0 <= a <= b < len(s.get("shots", []))): errs.append(f"caption shots out of range: {c.get('text')!r}")
    if not 6 <= len(s.get("shots", [])) <= 14: errs.append("use 6-14 shots")
    for c, g in zip(s.get("captions", []), caption_groups(s)):   # a caption naming a temple or ghat needs a shot of it on screen
        named = {tag for name, tag in PLACE_NAMES.items() if name in c.get("text", "").replace("*", "").replace("-", " ").lower()}
        seen = norm(t for i in g if i < len(s.get("shots", [])) for t in s["shots"][i].get("tags") or [])
        if named and not named & seen: errs.append(f"caption {c['text']!r} names {sorted(named)}: tag one of its own shots (from its first shot up to the next caption's first shot) with that place")
    yt, ig = s.get("youtube") or {}, s.get("instagram") or {}
    if len(yt.get("title", "")) > 100: errs.append("YouTube title over 100 characters")
    allt = " ".join(texts + [yt.get("title", ""), yt.get("description", ""), ig.get("caption", "")])
    low = allt.lower()
    for w in BANNED:
        if w in low: errs.append(f"banned phrase: {w!r}")
    for m in FREE_WORDS.finditer(allt):
        ctx = low[max(0, m.start() - 60): m.end() + 60]
        if any(x in ctx for x in ("breakfast", "shuttle", "stay", "room", "pickup", "pick-up", "wifi", "parking")):
            errs.append(f"do not call our services free/complimentary: ...{ctx}...")
    if "todo" in low: errs.append("text contains TODO")
    if re.search(r"\b\d{1,2}\s*(guests|people|persons)\b", low): errs.append("no exact guest counts")
    return errs


# Tags that describe a scene, not one place. Any other tag on a place shot names a place, and only a photo of that place may show.
GENERIC = {"temple", "night", "ghat", "aarti", "ujjain", "festival", "deity", "painting", "devotees", "people", "crowd", "darshan", "street", "road", "day",
           "morning", "evening", "winter", "shikhar", "shikhara", "temple courtyard", "mood", "diya", "bells", "river", "flowers", "incense", "lamp"}
ALIAS = {"mahakal": "mahakaleshwar", "kshipra": "shipra", "kaal bhairav": "kal bhairav", "harsiddhi marg": "harsiddhi road", "vedhshala": "vedh shala"}
UJJAIN = {"ujjain", "mahakaleshwar", "harsiddhi", "kal bhairav", "ram ghat", "shipra", "mangalnath", "vedh shala", "deity"}
PLACE_NAMES = {"harsiddhi": "harsiddhi", "kal bhairav": "kal bhairav", "ram ghat": "ram ghat", "mangalnath": "mangalnath", "omkareshwar": "omkareshwar", "maheshwar": "maheshwar"}
VILLA_TAGS = {t.lower() for p in LIB if p["path"].startswith("villas/") for t in p["tags"]} - {"night"}


def norm(tags):
    out = set()
    for t in tags:
        t = t.lower().replace("-", " ").strip(); out.add(ALIAS.get(t, t))
    return out


def is_place(tags):
    """A shot of a temple, ghat or town (not of our rooms)."""
    t = norm(tags)
    return bool(t) and not t & norm(VILLA_TAGS) and "exterior" not in t and "mood" not in t


def shows(p, tags):
    """True when this place photo really shows what the tags ask for."""
    have, want = norm(p["tags"]), norm(tags)
    named = want - GENERIC
    return bool(have & named) if named else bool(have & want) and bool(have & UJJAIN)


def caption_groups(s):
    """Which shots play under each caption: from its first shot up to the next caption's first shot."""
    n, caps = len(s.get("shots", [])), s.get("captions", [])[:4]
    starts = [min(max(0, (c.get("shots") or [0])[0]), max(0, n - 1)) for c in caps]
    return [range(a, max(a + 1, starts[i + 1] if i + 1 < len(starts) else n)) for i, a in enumerate(starts)]


def pick_photos(tags, villa, n, used, place=False):
    pool = [p for p in LIB if reusable(p) and os.path.exists(os.path.join(ROOT, p["path"]))]
    if place: pool = [p for p in pool if not p["path"].startswith("villas/") and shows(p, tags)]
    else: pool = [p for p in pool if p["path"].startswith(f"villas/{villa}/")] or [p for p in pool if p["path"].startswith("villas/")]
    def size_ok(p):
        try:
            w, h = Image.open(os.path.join(ROOT, p["path"])).size
            return min(w, h) >= 700
        except Exception: return False
    tagset = norm(tags)
    if not tagset & {"devotees", "people", "crowd"}:   # strangers posing in a photo make a reel look like someone's album
        pool = [p for p in pool if not re.search(r"\b(men|man|women|woman|devotees|people|crowd|visitors|boy|girl|family|pilgrims)\b", (p.get("alt") or "").lower())]
    plain = {"bathroom", "wardrobe", "hallway", "entrance"} - tagset   # unglamorous unless asked for
    scored = sorted(pool, key=lambda p: (-len(tagset & norm(p["tags"])), bool(plain & set(p["tags"])), p["path"] in used, p["path"]))
    return [p for p in scored if size_ok(p)][:n]


def pick_clip(tags, clips, used, mood_ok):
    tagset = set(t.lower() for t in tags)
    best = None
    for c in clips:
        if c["path"] in used: continue
        if c.get("mood") and not mood_ok: continue
        ov = len(tagset & set(t.lower() for t in c.get("tags", [])))
        if ov and (best is None or ov > best[0]): best = (ov, c)
    return best[1] if best else None


def build(s, data_dir=None, footage=None):
    clips = json.load(open(footage)).get("clips", []) if footage and os.path.exists(footage) else []
    used = set()
    if data_dir and os.path.exists(os.path.join(data_dir, "log.json")):
        for r in json.load(open(os.path.join(data_dir, "log.json"))).get("reels", [])[-7:]:
            used.update(r.get("photos", []))
    villa = s.get("villa") or "rudrangan"
    hook_p = pick_photos(s.get("hook_tags") or ["mahakaleshwar", "night"], villa, 1, used, place=s.get("format") != "stay_tour")
    if not hook_p and s.get("format") != "stay_tour": hook_p = pick_photos(["mahakaleshwar"], villa, 1, used, place=True)
    if not hook_p: hook_p = pick_photos(["exterior", "night"], villa, 1, used)
    taken = {hook_p[0]["path"]}
    shots = []
    LAYOUTS = ["full", "frame", "full", "stack", "full", "frame", "full", "split", "full", "frame"]
    vi = 0
    for i, sh in enumerate(s["shots"]):
        tags = sh.get("tags") or []
        # real video first: own clips for any tag, stock clips only for mood shots
        clip = pick_clip(tags, clips, taken, mood_ok="mood" in tags or bool(set(tags) & {"diya", "aarti", "bells", "river", "flowers", "incense", "lamp"}))
        if clip:
            taken.add(clip["path"])
            shots.append({"video": clip["path"], "photo": None, "layout": "video", "transition": sh.get("transition") or TRANSITIONS[i % len(TRANSITIONS)],
                          "credit": clip.get("credit") if clip.get("source") != "own" else None, "particles": True})
            continue
        place = is_place(tags)
        cands = [p for p in pick_photos(tags, villa, 14, used | taken, place=place) if p["path"] not in taken]
        # no free photo of that place: show a room, marked so the edit leaves it out when the caption has a better shot
        missing = not cands and place
        if missing: place = False
        if not cands: cands = [p for p in pick_photos([], villa, 30, used | taken) if p["path"] not in taken]
        if not cands: break
        p = cands[0]; taken.add(p["path"])
        layout = sh.get("layout") or ("full" if place else LAYOUTS[vi % len(LAYOUTS)])
        if not place: vi += 1
        item = {"photo": p["path"], "layout": layout, "move": sh.get("move") or MOVES[i % len(MOVES)],
                "transition": sh.get("transition") or TRANSITIONS[i % len(TRANSITIONS)], "credit": credit(p), "particles": place}
        if missing: item["stand_in"] = True
        if layout in ("stack", "split"):
            extra = [q for q in cands[1:] if q["path"] not in taken][: 2 if layout == "stack" else 1]
            if len(extra) < (2 if layout == "stack" else 1): item["layout"] = "frame"
            else:
                item["photos"] = [q["path"] for q in extra]; taken.update(item["photos"])
        shots.append(item)
    hook = s["hook"] if isinstance(s["hook"], list) else [s["hook"]]
    style = (s.get("music") or {}).get("style", "cinematic")
    spec = {"hook": {"photo": hook_p[0]["path"], "lines": hook[:2], "label": s.get("hook_label"), "credit": credit(hook_p[0]),
                     "particles": s.get("format") != "stay_tour"},
            "shots": shots, "captions": [dict(c, group=[g.start, g.stop]) for c, g in zip(s["captions"][:4], caption_groups(s))], "beats_per_shot": [4, 2, 2, 4, 2, 4],
            "endcard": {"tag": s.get("endcard_tag") or "Where devotion feels at home", "cta": "Book direct on WhatsApp", "seconds": 3.6},
            "music_style": style}
    return spec, sorted(taken)


def main():
    a = sys.argv[1:]
    if a[0] == "--check":
        s = json.load(open(a[1])); errs = check(s)
        print("\n".join(errs) if errs else "OK: script passes"); sys.exit(1 if errs else 0)
    data = a[a.index("--data") + 1] if "--data" in a else None
    s = json.load(open(a[0])); errs = check(s)
    if errs: sys.exit("script fails checks:\n" + "\n".join(errs))
    spec, photos = build(s, data, os.path.join(os.path.dirname(os.path.abspath(a[0])), "footage.json"))
    json.dump(spec, open(a[1], "w"), indent=1, ensure_ascii=False)
    meta = {k: s.get(k) for k in ("date", "format", "topic", "idea", "hook", "youtube", "instagram", "sources")}
    meta["photos"] = photos; meta["song_source"] = "instagram_trending" if (s.get("instagram") or {}).get("audio_id") else "own"
    json.dump(meta, open(a[2], "w"), indent=1, ensure_ascii=False)
    print(f"spec: {len(spec['shots'])} shots, hook photo {spec['hook']['photo']}")


if __name__ == "__main__":
    main()
