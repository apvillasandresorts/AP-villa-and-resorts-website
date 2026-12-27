"""AP Villas reels engine: the self-learning step.

usage: python scripts/reels/learn.py DATA_DIR/log.json OUT.json [--seed N]

Each reel in the log carries its labels (format, topic cluster, song source, length, posting hour) and, once 48 hours
have passed, its results (metrics.py). A reel "wins" when its reach beats the median of the reels before it.
Thompson sampling then picks today's format and leanings: labels that win more get picked more, but every label keeps
a chance, so new ideas still get tested (no getting stuck on one format). Pure Python, no network: tested in tests/.
"""
import datetime as dt, json, random, statistics, sys

FORMATS = {
    "pov_time": "It's <time> in Ujjain and you're at <place>: one evocative moment, then the stay",
    "stay_tour": "POV room tour of one villa: why it works for a darshan trip",
    "mahakal_story": "A Mahakal or Ujjain legend told in 5-6 lines, sourced, framed as legend",
    "ujjain_update": "Dated Ujjain update (crowd, timings, event) from today's news, sourced",
    "guide_tip": "One practical tip from a blog post (booking, timings, what to carry)",
    "festival_countdown": "Countdown to the next big date (New Year, Mahashivratri, Simhastha 2028)",
    "mistakes_list": "'N mistakes first-timers make at Mahakal / in Ujjain': numbered, practical, made to be forwarded",
    "itinerary_fast": "'2 days in Ujjain, every stop': fast numbered itinerary people save",
}
DIMENSIONS = ("format", "topic", "song_source", "length", "hour")
MIN_AGE_H = 48


def reach(r):
    m = r.get("metrics") or {}
    yt, ig = m.get("youtube") or {}, m.get("instagram") or {}
    return (yt.get("views") or 0) + (ig.get("reach") or ig.get("views") or 0)


def engagement(r):
    m = r.get("metrics") or {}
    yt, ig = m.get("youtube") or {}, m.get("instagram") or {}
    return sum((x.get(k) or 0) for x in (yt, ig) for k in ("likes", "comments", "shares", "saved"))


def score_log(reels):
    """Mark each measured reel as a win or loss against the median reach of the reels before it."""
    done = [r for r in reels if r.get("metrics") and (r["metrics"].get("age_hours") or 0) >= MIN_AGE_H]
    history = []
    for r in done:
        base = statistics.median(history) if history else None
        val = reach(r)
        r["score"] = {"reach": val, "baseline": base, "win": (val > base) if base is not None else None, "engagement": engagement(r)}
        history.append(val)
    return done


def posterior(done):
    stats = {d: {} for d in DIMENSIONS}
    for r in done:
        w = r["score"]["win"]
        if w is None: continue
        for d in DIMENSIONS:
            v = str(r.get(d) or "unknown")
            a, b = stats[d].get(v, (1, 1))
            stats[d][v] = (a + (1 if w else 0), b + (0 if w else 1))
    return stats


def choose(stats, options, rng):
    """Thompson sampling: draw from each option's Beta and take the best draw."""
    draws = {o: rng.betavariate(*stats.get(o, (1, 1))) for o in options}
    best = max(draws, key=draws.get)
    known = stats.get(best, (1, 1))
    return best, {"draw": round(draws[best], 3), "wins": known[0] - 1, "losses": known[1] - 1, "exploring": sum(known) <= 4}


def main(log_path, out, seed=None):
    try: log = json.load(open(log_path))
    except FileNotFoundError: log = {"reels": []}
    reels = log.get("reels", [])
    done = score_log(reels)
    stats = posterior(done)
    rng = random.Random(seed)
    today = (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=30)).date().isoformat()
    recent = [r.get("format") for r in reels[-2:]] + [r.get("format") for r in reels if r.get("date") == today]
    fmts = [f for f in FORMATS if f not in recent] or [f for f in FORMATS if f not in recent[:2]] or list(FORMATS)   # varied within the day, never three in a row
    fmt, why = choose(stats["format"], fmts, rng)
    hour, why_h = choose(stats["hour"], ["07", "12", "18", "20"], rng)
    length, why_l = choose(stats["length"], ["short", "medium"], rng)
    ranked = {d: sorted(({"value": v, "wins": a - 1, "losses": b - 1, "rate": round(a / (a + b), 2)} for v, (a, b) in stats[d].items()), key=lambda x: -x["rate"]) for d in DIMENSIONS}
    plan = {"format": fmt, "format_idea": FORMATS[fmt], "format_reason": why, "post_hour_ist": hour, "length": length,
            "length_seconds": {"short": [15, 22], "medium": [24, 35]}[length], "measured_reels": len(done),
            "leaderboard": ranked, "best_reels": sorted(({k: r.get(k) for k in ("date", "format", "topic", "hook", "song")} | {"reach": r["score"]["reach"]} for r in done), key=lambda x: -x["reach"])[:5],
            "worst_reels": sorted(({k: r.get(k) for k in ("date", "format", "topic", "hook", "song")} | {"reach": r["score"]["reach"]} for r in done), key=lambda x: x["reach"])[:5]}
    json.dump(plan, open(out, "w"), indent=1, ensure_ascii=False)
    json.dump(log, open(log_path, "w"), indent=1, ensure_ascii=False) if reels else None
    print(f"today: {fmt} ({'exploring' if why['exploring'] else 'exploiting'}), post at {hour}:00 IST, {length}; {len(done)} reels measured")
    return plan


if __name__ == "__main__":
    a = sys.argv[1:]
    seed = int(a[a.index("--seed") + 1]) if "--seed" in a else None
    main(a[0], a[1], seed)
