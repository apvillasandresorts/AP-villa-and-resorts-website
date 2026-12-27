"""One-time YouTube connection for the reels engine. Run it on the owner's own computer (it opens a browser).

What it does:
  1. Opens Google's consent page for the AP Villas and Resorts channel (scopes: upload videos, read the channel,
     read YouTube Analytics). You pick the channel's account and press Allow.
  2. Catches the answer on http://127.0.0.1 (this computer only) and gets a refresh token.
  3. Saves YT_CLIENT_ID, YT_CLIENT_SECRET and YT_REFRESH_TOKEN as GitHub Actions secrets with `gh secret set`
     (values go in on stdin; nothing is printed or written to disk).
  4. With --upload DAY, uploads that day's reel from the reels-data branch through the engine (default private).

usage:
  python3 scripts/reels/yt-connect.py ~/Downloads/client_secret_XXXX.json [--upload 2026-12-28 [--public]]

Needs: a Google Cloud OAuth client of type "Desktop app" (its JSON file), the YouTube Data API v3 and
YouTube Analytics API enabled, the OAuth consent screen set to "In production" (in Testing the token dies after 7 days),
and the GitHub CLI signed in (`gh auth status`).
"""
import http.server, json, os, secrets, subprocess, sys, tempfile, threading, urllib.parse, urllib.request, webbrowser

REPO = "apvillasandresorts/AP-villa-and-resorts-website"
SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly"
HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    a = sys.argv[1:]
    if not a or a[0].startswith("-"): sys.exit(__doc__)
    cfg = json.load(open(os.path.expanduser(a[0])))
    c = cfg.get("installed") or cfg.get("web") or {}
    cid, csec = c.get("client_id"), c.get("client_secret")
    if not cid or not csec: sys.exit("That file has no client_id/client_secret. Download the JSON of a Desktop-app OAuth client.")

    got, state = {}, secrets.token_urlsafe(16)

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))
            if q.get("state") == state: got.update(q)
            self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers()
            self.wfile.write(("<h2>" + ("Done. You can close this tab." if "code" in q else "Not allowed: " + q.get("error", "?")) + "</h2>").encode())
        def log_message(self, *x): pass

    srv = http.server.HTTPServer(("127.0.0.1", 0), H)
    redirect = "http://127.0.0.1:%d/" % srv.server_port
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
        "client_id": cid, "redirect_uri": redirect, "response_type": "code", "scope": SCOPES,
        "access_type": "offline", "prompt": "consent select_account", "state": state})
    print("Opening Google. Choose the AP Villas and Resorts channel account and press Allow.\nIf no browser opens, open this link:\n" + url)
    webbrowser.open(url)
    while "code" not in got and "error" not in got: srv.handle_request()
    if "error" in got: sys.exit("Google said: " + got["error"])

    data = urllib.parse.urlencode({"code": got["code"], "client_id": cid, "client_secret": csec,
                                   "redirect_uri": redirect, "grant_type": "authorization_code"}).encode()
    tok = json.loads(urllib.request.urlopen("https://oauth2.googleapis.com/token", data).read())
    if not tok.get("refresh_token"): sys.exit("Google gave no refresh token. Remove the app at myaccount.google.com/permissions and run again.")

    req = urllib.request.Request("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
                                 headers={"Authorization": "Bearer " + tok["access_token"]})
    ch = (json.loads(urllib.request.urlopen(req).read()).get("items") or [{}])[0]
    name = ch.get("snippet", {}).get("title", "?")
    print("Signed in as channel:", name)
    if "ap villas" not in name.lower():
        if input("That is not AP Villas and Resorts. Save anyway? (y/N) ").strip().lower() != "y": sys.exit("Stopped. Run again and pick the channel's account.")

    for k, v in (("YT_CLIENT_ID", cid), ("YT_CLIENT_SECRET", csec), ("YT_REFRESH_TOKEN", tok["refresh_token"])):
        subprocess.run(["gh", "secret", "set", k, "--repo", REPO], input=v.encode(), check=True)
    print("Saved the three YouTube secrets in GitHub. The engine can now upload.")

    if "--upload" in a:
        day = a[a.index("--upload") + 1]
        mode = "public" if "--public" in a else "private"
        d = tempfile.mkdtemp()
        base = "https://raw.githubusercontent.com/%s/reels-data/reels/%s/" % (REPO, day)
        for f in ("reel.mp4", "meta.json"): urllib.request.urlretrieve(base + f, os.path.join(d, f))
        os.environ.update(YT_CLIENT_ID=cid, YT_CLIENT_SECRET=csec, YT_REFRESH_TOKEN=tok["refresh_token"])
        sys.path.insert(0, HERE); import publish
        r = publish.youtube(os.path.join(d, "reel.mp4"), json.load(open(os.path.join(d, "meta.json"))), mode)
        print("Uploaded (%s): %s" % (r["youtube_status"], r["youtube_url"]))


if __name__ == "__main__":
    main()
