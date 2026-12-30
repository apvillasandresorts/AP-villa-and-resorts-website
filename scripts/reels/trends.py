"""AP Villas reels engine: what is getting reach right now, from real data only.

usage: python scripts/reels/trends.py OUT.json

Sources (each is optional; a missing key just skips that source and the brief says so):
  - YouTube Data API (YT_API_KEY, or the channel's own login; searched once a day): most-viewed Shorts of the last 14 days for Ujjain / Mahakal searches, with views and likes.
    About 500 of the free 10,000 daily quota units.
  - Instagram Graph API (IG_TOKEN + IG_USER_ID, Facebook Login): trending songs from Meta's Audio API (ig_audio), plus songs
    found for devotional and Ujjain searches, with is_ads_eligible; top posts for #ujjain #mahakal #mahakaleshwar #ujjainmahakal.
  - Google search demand and keywords (research/search-*.json from scripts/search-demand/run.mjs --dry).
  - Ujjain news of the last 3 days (research/news.json from scripts/news/run.mjs --dry).
  - The blog (content/published.json): titles and clusters to turn into reels.
  - Our own reels' results (REELS_DATA_DIR/log.json), for the learning step.
"""
import glob, json, os, sys, time, datetime as dt, urllib.parse, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
YT_QUERIES = ["Ujjain Mahakal", "Mahakaleshwar Ujjain", "Ujjain trip", "Bhasma Aarti", "Ujjain hotel"]
IG_TAGS = ["ujjain", "mahakal", "mahakaleshwar", "ujjainmahakal"]
IG_AUDIO_SEARCHES = ["mahakal", "shiv", "har har mahadev", "bhajan", "devotional", "ujjain"]
GRAPH = "https://graph.facebook.com/v22.0/"


def get(url, timeout=30, token=None):
    h = {"User-Agent": "APVillasReelsBot/1.0 (+https://www.apvillasandresorts.in)"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def youtube_auth():
    """Query and token for YouTube reads: the API key when there is one, otherwise the channel's own login (youtube.readonly)."""
    key = os.environ.get("YT_API_KEY", "").strip()
    if key: return {"key": key}, None
    need = {k: os.environ.get(k, "").strip() for k in ("YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN")}
    if not all(need.values()): return None
    data = urllib.parse.urlencode({"client_id": need["YT_CLIENT_ID"], "client_secret": need["YT_CLIENT_SECRET"],
                                   "refresh_token": need["YT_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    with urllib.request.urlopen("https://oauth2.googleapis.com/token", data, timeout=30) as r:
        return {}, json.loads(r.read().decode())["access_token"]


def todays_shorts(data_dir):
    """Top Shorts already fetched for an earlier reel today: uploads share the free daily quota, so search once a day."""
    day = (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=30)).date().isoformat()
    for p in sorted(glob.glob(os.path.join(data_dir, day + "-*", "brief.json"))) if data_dir else []:
        try: found = json.load(open(p)).get("youtube_top_shorts")
        except Exception: continue
        if found: return found
    return None


def youtube(auth, token):
    since = (dt.datetime.utcnow() - dt.timedelta(days=14)).strftime("%Y-%m-%dT%H:%M:%SZ")
    ids = {}
    for q in YT_QUERIES:
        u = "https://www.googleapis.com/youtube/v3/search?" + urllib.parse.urlencode(dict(
            part="snippet", q=q, type="video", videoDuration="short", order="viewCount", publishedAfter=since,
            regionCode="IN", maxResults=15, **auth))
        for it in get(u, token=token).get("items", []):
            ids[it["id"]["videoId"]] = q
    if not ids: return []
    out = []
    idl = list(ids)
    for i in range(0, len(idl), 50):
        u = "https://www.googleapis.com/youtube/v3/videos?" + urllib.parse.urlencode(dict(part="snippet,statistics,contentDetails", id=",".join(idl[i:i + 50]), **auth))
        for v in get(u, token=token).get("items", []):
            s, st = v["snippet"], v.get("statistics", {})
            out.append(dict(title=s["title"], channel=s["channelTitle"], published=s["publishedAt"][:10], query=ids[v["id"]],
                            views=int(st.get("viewCount", 0)), likes=int(st.get("likeCount", 0)), comments=int(st.get("commentCount", 0)),
                            tags=(s.get("tags") or [])[:8], url="https://www.youtube.com/shorts/" + v["id"]))
    out.sort(key=lambda x: -x["views"])
    return out[:25]


def instagram(token, uid):
    res = {"trending_songs": [], "matched_songs": [], "top_posts": []}
    base = dict(user_id=uid, access_token=token)
    def songs(**kw):
        j = get(GRAPH + "ig_audio?" + urllib.parse.urlencode(dict(base, audio_type="music", **kw)))
        return [dict(audio_id=a["audio_id"], title=a.get("title"), artist=a.get("display_artist"), seconds=round((a.get("duration_in_ms") or 0) / 1000),
                     ads_ok=a.get("is_ads_eligible"), preview=a.get("download_url")) for a in j.get("audio", [])]
    res["trending_songs"] = songs()                         # no search_query = Meta's trending list
    seen = {s["audio_id"] for s in res["trending_songs"]}
    for q in IG_AUDIO_SEARCHES:
        try:
            for s in songs(search_query=q):
                if s["audio_id"] not in seen: s["search"] = q; res["matched_songs"].append(s); seen.add(s["audio_id"])
        except Exception as e:
            print("ig audio search", q, e)
    for tag in IG_TAGS:   # Meta allows 30 different hashtags per 7 days; these 4 are reused daily
        try:
            hid = get(GRAPH + "ig_hashtag_search?" + urllib.parse.urlencode(dict(base, q=tag)))["data"][0]["id"]
            j = get(GRAPH + hid + "/top_media?" + urllib.parse.urlencode(dict(base, fields="caption,media_type,media_product_type,like_count,comments_count,permalink,timestamp", limit=25)))
            for m in j.get("data", []):
                if m.get("media_product_type") == "REELS" or m.get("media_type") == "VIDEO":
                    res["top_posts"].append(dict(tag=tag, caption=(m.get("caption") or "")[:220], likes=m.get("like_count"), comments=m.get("comments_count"),
                                                 date=(m.get("timestamp") or "")[:10], url=m.get("permalink")))
        except Exception as e:
            print("ig hashtag", tag, e)
    res["top_posts"].sort(key=lambda x: -(x["likes"] or 0))
    res["top_posts"] = res["top_posts"][:25]
    return res


def local(path, pick):
    p = os.path.join(ROOT, path)
    if not os.path.exists(p): return None
    try: return pick(json.load(open(p)))
    except Exception as e: return {"error": str(e)}


def main(out):
    brief = {"made_at": dt.datetime.utcnow().isoformat(timespec="seconds") + "Z", "missing": []}
    try:
        shorts = todays_shorts(os.environ.get("REELS_DATA_DIR", ""))
        auth = None if shorts else youtube_auth()
        if shorts: brief["youtube_top_shorts"] = shorts
        elif auth: brief["youtube_top_shorts"] = youtube(*auth)
        else: brief["missing"].append("YouTube trend search: YouTube not connected yet")
    except Exception as e: brief["missing"].append(f"YouTube search failed: {e}")
    tok, uid = os.environ.get("IG_TOKEN", "").strip(), os.environ.get("IG_USER_ID", "").strip()
    if tok and uid:
        try: brief["instagram"] = instagram(tok, uid)
        except Exception as e: brief["missing"].append(f"Instagram failed: {e}")
    else: brief["missing"].append("Instagram trending songs and hashtags: Instagram not connected yet")

    brief["search_keywords"] = local("research/search-keywords.json", lambda j: j if isinstance(j, list) else {k: v for k, v in j.items() if k != "wiki"})
    brief["search_demand"] = local("research/search-demand.json", lambda j: j.get("demand"))
    cutoff = (dt.datetime.utcnow() - dt.timedelta(days=3)).isoformat()
    brief["news"] = local("research/news.json", lambda j: [dict(title=n.get("title"), source=n.get("source"), date=(n.get("published_at") or "")[:10], url=n.get("url"), category=n.get("category"), impact=n.get("impact"))
                                                    for n in sorted(j.get("news", []), key=lambda n: -(n.get("score") or 0)) if (n.get("published_at") or "") >= cutoff][:20])
    brief["blog_posts"] = local("content/published.json", lambda j: [dict(title=p["title"], cluster=p.get("cluster"), keyword=p.get("keyword"), url=p.get("url"), date=p.get("date"))
                                                                for p in sorted(j["posts"], key=lambda p: p.get("date", ""), reverse=True)][:60])
    data = os.environ.get("REELS_DATA_DIR", "")
    if data and os.path.exists(os.path.join(data, "log.json")):
        log = json.load(open(os.path.join(data, "log.json")))
        brief["our_recent_reels"] = [{k: r.get(k) for k in ("date", "format", "topic", "hook", "song", "metrics", "score")} for r in log.get("reels", [])[-30:]]
    for k_ in [k for k, v in brief.items() if v is None]: brief["missing"].append(f"{k_}: no data file this run"); del brief[k_]
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    json.dump(brief, open(out, "w"), indent=1, ensure_ascii=False)
    print("brief:", {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in brief.items() if k != "made_at"})


if __name__ == "__main__":
    main(sys.argv[1])
