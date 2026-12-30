"""AP Villas reels engine: upload to YouTube and Instagram, and read results back for the learning step.

usage:
  python scripts/reels/publish.py youtube VIDEO.mp4 META.json MODE        MODE: private | scheduled | public
  python scripts/reels/publish.py instagram VIDEO_URL META.json MODE      MODE: off | public   (Instagram has no private posts)
  python scripts/reels/publish.py metrics DATA_DIR/log.json

Secrets (GitHub Actions secrets, never in the repo):
  YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN   OAuth for the channel's Google account (scope youtube.upload + youtube.readonly
                                                     + yt-analytics.readonly), granted once by the owner
  IG_TOKEN, IG_USER_ID                               long-lived Facebook Login token for the Instagram professional account
Prints one JSON line with the result (ids and links), which the workflow stores in the log.
"""
import json, os, sys, time, datetime as dt, urllib.parse, urllib.request

GRAPH = "https://graph.facebook.com/v22.0/"
FACTS = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "content", "business-facts.json")))["business"]


def http(url, data=None, headers=None, method=None, timeout=120):
    if isinstance(data, dict): data = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read().decode() or "{}"
            return json.loads(body), dict(r.headers)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code} from {url.split('?')[0]}: {e.read().decode()[:400]}")


def yt_token():
    j, _ = http("https://oauth2.googleapis.com/token", {"client_id": os.environ["YT_CLIENT_ID"], "client_secret": os.environ["YT_CLIENT_SECRET"],
                                                         "refresh_token": os.environ["YT_REFRESH_TOKEN"], "grant_type": "refresh_token"})
    return j["access_token"]


def youtube(video, meta, mode):
    y = meta["youtube"]; tok = yt_token()
    status = {"privacyStatus": "private", "selfDeclaredMadeForKids": False, "containsSyntheticMedia": False}
    if mode == "public": status["privacyStatus"] = "public"
    if mode == "scheduled":   # private now, YouTube makes it public at the chosen hour (IST)
        hour = int(meta.get("post_hour_ist") or 18)
        day = dt.date.fromisoformat(meta["date"])
        at = dt.datetime(day.year, day.month, day.day, hour, 0) - dt.timedelta(hours=5, minutes=30)
        if at < dt.datetime.utcnow() + dt.timedelta(minutes=20): at = dt.datetime.utcnow() + dt.timedelta(hours=1)
        status["publishAt"] = at.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    desc = y.get("description", "")
    if FACTS["website"] not in desc: desc += "\n" + FACTS["website"]
    body = {"snippet": {"title": y["title"][:100], "description": desc[:4900], "tags": y.get("tags", [])[:15], "categoryId": "19",
                        "defaultLanguage": "en"}, "status": status}
    size = os.path.getsize(video)
    def start(b):
        return http("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
                    json.dumps(b).encode(), {"Authorization": "Bearer " + tok, "Content-Type": "application/json; charset=UTF-8",
                                             "X-Upload-Content-Length": str(size), "X-Upload-Content-Type": "video/mp4"}, "POST")[1]
    try: h = start(body)
    except RuntimeError as e:   # YouTube refused an optional detail: send only the basics rather than lose the reel
        if "HTTP 400" not in str(e): raise
        print("YouTube refused the full details, retrying with the basics:", e, file=sys.stderr)
        basic = {"snippet": {k: body["snippet"][k] for k in ("title", "description", "categoryId")},
                 "status": {k: v for k, v in status.items() if k != "containsSyntheticMedia"}}
        h = start(basic)
    loc = h.get("Location") or h.get("location")
    j, _ = http(loc, open(video, "rb").read(), {"Authorization": "Bearer " + tok, "Content-Type": "video/mp4"}, "PUT", timeout=600)
    return {"youtube_id": j["id"], "youtube_url": "https://www.youtube.com/shorts/" + j["id"], "youtube_status": status.get("publishAt") and "scheduled" or status["privacyStatus"],
            "youtube_publish_at": status.get("publishAt")}


def instagram(video_url, meta, mode):
    if mode != "public": return {"instagram": "not posted (mode " + mode + ")"}
    tok, uid = os.environ["IG_TOKEN"], os.environ["IG_USER_ID"]
    ig = meta["instagram"]
    params = {"media_type": "REELS", "video_url": video_url, "caption": ig["caption"][:2100], "share_to_feed": "true", "access_token": tok}
    if ig.get("audio_id"):   # Meta's own licensed trending song, laid over the reel; our whooshes stay underneath
        params["audio_configuration"] = json.dumps({"audio_id": ig["audio_id"], "audio_volume": 100, "video_volume": 35})
    c, _ = http(GRAPH + uid + "/media", params)
    cid = c["id"]
    for _ in range(60):   # Meta processes the video before it can be published
        s, _ = http(GRAPH + cid + "?" + urllib.parse.urlencode({"fields": "status_code,status", "access_token": tok}))
        if s.get("status_code") == "FINISHED": break
        if s.get("status_code") == "ERROR": raise RuntimeError("Instagram could not process the video: " + str(s.get("status")))
        time.sleep(10)
    p, _ = http(GRAPH + uid + "/media_publish", {"creation_id": cid, "access_token": tok})
    link, _ = http(GRAPH + p["id"] + "?" + urllib.parse.urlencode({"fields": "permalink", "access_token": tok}))
    return {"instagram_id": p["id"], "instagram_url": link.get("permalink")}


def metrics(log_path):
    """Results for every reel younger than 30 days: views, likes, comments (+ YouTube watch %, Instagram reach, shares, saves)."""
    log = json.load(open(log_path)); now = dt.datetime.utcnow()
    yt_ok = all(os.environ.get(k) for k in ("YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"))
    tok = yt_token() if yt_ok else None
    for r in log.get("reels", []):
        made = dt.datetime.fromisoformat(r["made_at"].rstrip("Z"))
        age = (now - made).total_seconds() / 3600
        if age > 24 * 30: continue
        m = r.setdefault("metrics", {}); m["age_hours"] = round(age, 1); m["read_at"] = now.isoformat(timespec="minutes") + "Z"
        if tok and r.get("youtube_id"):
            try:
                j, _ = http("https://www.googleapis.com/youtube/v3/videos?" + urllib.parse.urlencode({"part": "statistics,status", "id": r["youtube_id"]}), headers={"Authorization": "Bearer " + tok})
                st = (j.get("items") or [{}])[0].get("statistics", {})
                m["youtube"] = {"views": int(st.get("viewCount", 0)), "likes": int(st.get("likeCount", 0)), "comments": int(st.get("commentCount", 0))}
                a, _ = http("https://youtubeanalytics.googleapis.com/v2/reports?" + urllib.parse.urlencode({
                    "ids": "channel==MINE", "startDate": r["date"], "endDate": now.date().isoformat(), "metrics": "averageViewPercentage,shares,subscribersGained",
                    "filters": "video==" + r["youtube_id"]}), headers={"Authorization": "Bearer " + tok})
                if a.get("rows"): m["youtube"].update(dict(zip(["avg_view_pct", "shares", "subs_gained"], a["rows"][0])))
            except Exception as e: m["youtube_error"] = str(e)[:200]
        if os.environ.get("IG_TOKEN") and r.get("instagram_id"):
            try:
                j, _ = http(GRAPH + r["instagram_id"] + "/insights?" + urllib.parse.urlencode({"metric": "reach,views,likes,comments,shares,saved,ig_reels_avg_watch_time", "access_token": os.environ["IG_TOKEN"]}))
                m["instagram"] = {x["name"]: (x.get("values") or [{}])[0].get("value") for x in j.get("data", [])}
            except Exception as e: m["instagram_error"] = str(e)[:200]
    json.dump(log, open(log_path, "w"), indent=1, ensure_ascii=False)
    print("metrics updated for", sum(1 for r in log.get("reels", []) if r.get("metrics")), "reels")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "metrics": metrics(a[1])
    else:
        meta = json.load(open(a[2]))
        print(json.dumps((youtube if a[0] == "youtube" else instagram)(a[1], meta, a[3])))
