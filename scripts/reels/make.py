"""AP Villas reels engine: from today's script to finished files (used by the daily workflow and for local tests).

usage: python scripts/reels/make.py WORK_DIR OUT_DIR [--data DATA_DIR]

WORK_DIR holds script.json (from the writer, or fallback.py), brief.json and learn.json.
OUT_DIR receives: reel.mp4 (YouTube and the file anyone can watch: our own or licensed music),
reel-ig.mp4 (Instagram: same edit; if the writer chose a trending song, the edit follows that song's beats and the file keeps
only our whooshes, because Instagram lays its licensed song over it), thumb.jpg, spec.json, meta.json.
"""
import json, os, shutil, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable


def run(*args):
    print("+", " ".join(args), flush=True)
    subprocess.run([PY, *args], check=True)


def text_seconds(spec):
    """Shortest reel in which the hook and every caption can be read (same reading times as render_reel.py), end card included."""
    hook = len(" ".join(spec["hook"].get("lines") or []).split())
    caps = sum(max(3.0, 1.2 + 0.34 * len(c["text"].split()) + (0.4 if c.get("sub") else 0)) + 0.25 for c in spec.get("captions", []))
    second = 3.2 if hook > 9 else 0   # a long hook is split over two titles
    return max(5.0, 1.5 + 0.33 * hook) + second + caps + max(3.5, spec["endcard"].get("seconds", 3.5)) + 0.6


def main(work, out, data=None):
    os.makedirs(out, exist_ok=True)
    script = os.path.join(work, "script.json")
    learn = json.load(open(os.path.join(work, "learn.json"))) if os.path.exists(os.path.join(work, "learn.json")) else {}
    spec_p, meta_p = os.path.join(out, "spec.json"), os.path.join(out, "meta.json")
    run(os.path.join(HERE, "plan.py"), script, spec_p, meta_p, *(["--data", data] if data else []))
    spec, meta = json.load(open(spec_p)), json.load(open(meta_p))
    lo, hi = learn.get("length_seconds", [22, 30])
    seconds = max((lo + hi) / 2 + 3.2, text_seconds(spec))   # + end card; longer when the captions need it, so none is dropped
    music = os.path.join(out, "music.wav")
    licensed = pick_licensed(spec.get("music_style", "cinematic"), data)
    if licensed:
        shutil.copy(licensed, music); meta["music"] = os.path.basename(licensed)
    else:
        seed = (int(meta["date"].replace("-", "")) * 10 + int(os.environ.get("REEL_SLOT") or 0)) % 100000   # each reel of the day gets its own music
        run(os.path.join(HERE, "make_music.py"), music, str(seconds), spec.get("music_style", "cinematic"), str(seed))
        meta["music"] = f"own:{spec.get('music_style', 'cinematic')}:{seed}"
        spec["drop_at"] = json.load(open(music + ".json"))["drop"]; os.remove(music + ".json")
    spec["music"] = music; spec["max_seconds"] = seconds
    json.dump(spec, open(spec_p, "w"), indent=1)
    run(os.path.join(HERE, "render_reel.py"), spec_p, os.path.join(out, "reel.mp4"), "--thumb", os.path.join(out, "thumb.jpg"))

    # Instagram version: cut to the trending song's beats when the writer picked one
    audio_id = (meta.get("instagram") or {}).get("audio_id")
    song = find_song(work, audio_id) if audio_id else None
    if song and song.get("preview"):
        prev = os.path.join(out, "ig-song-preview.m4a")
        try:
            urllib.request.urlretrieve(song["preview"], prev)   # Meta's own temporary preview link, used only to find the beats
            ig = dict(spec, beats_from=prev, mute_music=True, max_seconds=min(seconds, (song.get("seconds") or 60)))
            json.dump(ig, open(os.path.join(out, "spec-ig.json"), "w"), indent=1)
            run(os.path.join(HERE, "render_reel.py"), os.path.join(out, "spec-ig.json"), os.path.join(out, "reel-ig.mp4"))
            meta["song"] = f"{song.get('title')} · {song.get('artist')} (Instagram)"
        except Exception as e:
            print("Instagram song preview not usable, posting the main edit with the song laid over it:", e)
            shutil.copy(os.path.join(out, "reel.mp4"), os.path.join(out, "reel-ig.mp4"))
        finally:
            if os.path.exists(prev): os.remove(prev)
    else:
        shutil.copy(os.path.join(out, "reel.mp4"), os.path.join(out, "reel-ig.mp4"))
        meta["song"] = meta.get("music")
    os.remove(music)
    meta["post_hour_ist"] = learn.get("post_hour_ist", "18"); meta["length"] = learn.get("length", "medium")
    json.dump(meta, open(meta_p, "w"), indent=1, ensure_ascii=False)
    print("done:", os.listdir(out))


def find_song(work, audio_id):
    try:
        ig = json.load(open(os.path.join(work, "brief.json"))).get("instagram") or {}
        return next((s for s in ig.get("trending_songs", []) + ig.get("matched_songs", []) if s.get("audio_id") == audio_id), None)
    except Exception: return None


def pick_licensed(style, data):
    """Licensed library tracks (e.g. YouTube Audio Library downloads), decrypted by the workflow into $REELS_MUSIC_DIR/<style>/."""
    d = os.environ.get("REELS_MUSIC_DIR")
    if not d or not os.path.isdir(os.path.join(d, style)): return None
    tracks = sorted(f for f in os.listdir(os.path.join(d, style)) if f.lower().endswith((".mp3", ".wav", ".m4a")))
    if not tracks: return None
    recent = []
    if data and os.path.exists(os.path.join(data, "log.json")):
        recent = [r.get("music") for r in json.load(open(os.path.join(data, "log.json"))).get("reels", [])[-10:]]
    fresh = [t for t in tracks if t not in recent] or tracks
    return os.path.join(d, style, fresh[0])


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], a[1], a[a.index("--data") + 1] if "--data" in a else None)
