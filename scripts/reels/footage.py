"""AP Villas reels engine: real video footage the reels may legally use.

usage: python scripts/reels/footage.py WORK_DIR/script.json WORK_DIR/footage.json WORK_DIR/footage/

Two sources, in this order:
  1. Our own clips: content/reels-clips.json (clips shot by the owner or the caretaker; {path, tags, villa?, place?}).
     These are the most valuable: real AP Villas and real Ujjain.
  2. Pexels (PEXELS_API_KEY, free): HD portrait videos. The Pexels licence allows commercial use, ads, YouTube and
     Instagram, editing, no attribution needed (checked 27 Dec 2026: pexels.com/license). Not allowed: showing identifiable
     people in a bad light, implying they endorse us. Stock clips are only used for "mood" shots (lamps, bells, aarti
     flames, river at dusk, night sky); captions over them never name a specific place, because we cannot be sure where
     a stock clip was filmed.
Clips from other creators' reels or YouTube videos are never used (copyright claims, rejected ads).
"""
import json, os, sys, urllib.parse, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MOOD_QUERIES = {"diya": "diya oil lamp", "aarti": "aarti fire temple", "bells": "temple bell", "river": "river ghat india dusk",
                "night": "night sky stars timelapse", "flowers": "marigold flowers", "incense": "incense smoke", "lamp": "oil lamps festival"}


def own_clips():
    p = os.path.join(ROOT, "content", "reels-clips.json")
    if not os.path.exists(p): return []
    return [dict(c, source="own") for c in json.load(open(p)).get("clips", []) if os.path.exists(os.path.join(ROOT, c["path"]))]


def pexels(query, key, n=4):
    u = "https://api.pexels.com/videos/search?" + urllib.parse.urlencode({"query": query, "orientation": "portrait", "size": "medium", "per_page": n})
    req = urllib.request.Request(u, headers={"Authorization": key, "User-Agent": "APVillasReelsBot/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        j = json.loads(r.read().decode())
    out = []
    for v in j.get("videos", []):
        files = [f for f in v.get("video_files", []) if f.get("height") and f["height"] >= 1280 and f["height"] > f.get("width", 0)]
        if not files or v.get("duration", 0) < 4: continue
        f = min(files, key=lambda f: abs(f["height"] - 1920))
        out.append({"url": f["link"], "page": v.get("url"), "credit": f"Video: {v.get('user', {}).get('name', 'Pexels')} / Pexels", "duration": v.get("duration")})
    return out


def main(script_p, out_p, dl_dir):
    s = json.load(open(script_p))
    want = {t for sh in s.get("shots", []) for t in (sh.get("tags") or []) if t in MOOD_QUERIES}
    clips = own_clips()
    key = os.environ.get("PEXELS_API_KEY", "").strip()
    if key and want:
        os.makedirs(dl_dir, exist_ok=True)
        for tag in sorted(want):
            try:
                for k, v in enumerate(pexels(MOOD_QUERIES[tag], key)[:2]):
                    path = os.path.join(dl_dir, f"{tag}-{k}.mp4")
                    urllib.request.urlretrieve(v["url"], path)
                    clips.append({"path": path, "tags": [tag, "mood"], "credit": v["credit"], "page": v["page"], "source": "pexels", "mood": True})
            except Exception as e:
                print("pexels", tag, e)
    json.dump({"clips": clips}, open(out_p, "w"), indent=1)
    print(f"footage: {sum(c['source'] == 'own' for c in clips)} own clips, {sum(c['source'] == 'pexels' for c in clips)} stock clips")


if __name__ == "__main__":
    main(*sys.argv[1:4])
