"""AP Villas reels engine: a safe script for days when the writer could not run (no token, or it failed its checks).

usage: python scripts/reels/fallback.py WORK_DIR DATE
Writes WORK_DIR/script.json from a small set of hand-checked templates (facts only from content/business-facts.json wording),
rotating by date so the channel never posts the same reel twice in a row.
"""
import json, os, sys

WA = "https://wa.me/918999061598"
TAGS = ["ujjain", "mahakal", "mahakaleshwar", "ujjainmahakal", "jaimahakal", "ujjaintrip"]
T = [
    dict(format="pov_time", topic="mahakal-night", hook=["It's 9 PM in Ujjain", "and Mahakal's shikhar is lit"], hook_tags=["mahakaleshwar", "night", "temple"],
         caps=[("A calm room after darshan", "Rudrangan Suites"), ("Within 2 km of Mahakaleshwar", None), ("About 6 minutes by car", None), ("Ujjain, the way it should feel", None)],
         title="It's 9 PM in Ujjain and Mahakal's shikhar is lit #Shorts"),
    dict(format="stay_tour", topic="rudrangan-tour", hook=["POV: your room is 2 km from Mahakal", "Rudrangan Suites, Ujjain"], hook_tags=["bedroom", "wall-art"],
         caps=[("Wake up close to the temple", None), ("Rooms made for families on a darshan trip", None), ("A shuttle to Mahakal for in-house guests", None), ("Book direct, talk to us on WhatsApp", None)],
         title="POV: your room is 2 km from Mahakal #Shorts"),
    dict(format="pov_time", topic="bhasma-aarti-morning", hook=["It's 4 AM in Ujjain", "and Mahakal is waking up"], hook_tags=["mahakaleshwar", "temple", "shikhara"],
         caps=[("Our caretaker explains the aarti booking", None), ("A shuttle to Mahakal for in-house guests", None), ("Back to a quiet room before sunrise", None), ("Rest, then darshan again", None)],
         title="It's 4 AM in Ujjain and Mahakal is waking up #Shorts"),
]
SHOTS = [["bedroom", "wall-art"], ["bedroom", "light"], ["decor"], ["bedroom"], ["lounge", "sitting-area"], ["amenities"], ["bedroom", "night"], ["bedroom"], ["decor", "light"], ["bedroom"]]


def main(work, date):
    t = T[int(date.replace("-", "")) % len(T)]
    caps = [{"text": c, **({"sub": s} if s else {}), "shots": [i * 2, i * 2 + 1]} for i, (c, s) in enumerate(t["caps"])]
    shots = [{"tags": s} for s in SHOTS]
    if t["format"] == "pov_time": shots[0] = {"tags": t["hook_tags"]}
    s = {"date": date, "format": t["format"], "topic": t["topic"], "idea": "fallback template (writer did not run)", "hook": t["hook"], "hook_tags": t["hook_tags"],
         "villa": "rudrangan", "shots": shots, "captions": caps, "music": {"style": "cinematic"},
         "youtube": {"title": t["title"], "description": f"AP Villas & Resorts: stays within 2 km of Mahakaleshwar, Ujjain.\nBook direct on WhatsApp: {WA}", "tags": TAGS},
         "instagram": {"caption": t["hook"][0] + ".\nWho would you bring to Ujjain?\n" + " ".join("#" + x for x in TAGS), "audio_id": ""}, "sources": []}
    os.makedirs(work, exist_ok=True)
    json.dump(s, open(os.path.join(work, "script.json"), "w"), indent=1, ensure_ascii=False)
    print("fallback script:", t["topic"])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
