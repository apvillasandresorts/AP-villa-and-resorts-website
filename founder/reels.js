/**
 * AP Villas Founder OS · Reels engine (owner request 27 Dec 2026).
 * Shows what the daily reels engine (.github/workflows/reels.yml, scripts/reels/) made and learned:
 * the latest reel to watch, every reel with its results, what the learning step favours, the real trend data it used,
 * and what is connected. Data is public by design (the repo is public): it is read from the reels-data branch
 * (log.json and each day's brief/learn/meta files) and the videos from jsDelivr at the exact commit.
 * Nothing here uploads, posts or changes a setting: the buttons only open GitHub, YouTube or Instagram.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var esc = U.esc, $ = U.$, $$ = U.$$, dm = U.dm, toast = U.toast;
  var REPO = 'apvillasandresorts/AP-villa-and-resorts-website';
  var RAW = 'https://raw.githubusercontent.com/' + REPO + '/reels-data/reels/';
  var CDN = 'https://cdn.jsdelivr.net/gh/' + REPO + '@';
  var RUN = 'https://github.com/' + REPO + '/actions/workflows/reels.yml';
  var X = { log: null, day: {}, at: 0, err: null };
  var FMT = { pov_time: 'POV moment', stay_tour: 'Stay tour', mahakal_story: 'Mahakal story', ujjain_update: 'Ujjain update', guide_tip: 'Guide tip', festival_countdown: 'Festival countdown', mistakes_list: 'Mistakes to avoid', itinerary_fast: 'Fast itinerary' };

  function n0(v) { return v == null ? '—' : Math.round(Number(v) || 0).toLocaleString('en-IN'); }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function ext(url, label) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a>' : ''; }
  function table(head, rows, empty, num) {
    num = num || [];
    if (!rows.length) return '<div class="fo-empty">' + esc(empty) + '</div>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function getJSON(url) { return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function fileUrl(r, name) { var d = r.id || r.date; return r.files_sha ? CDN + r.files_sha + '/reels/' + d + '/' + name : RAW + d + '/' + name; }
  function reachOf(r) { var m = r.metrics || {}, y = m.youtube || {}, i = m.instagram || {}; return (y.views || 0) + (i.reach || i.views || 0); }
  function status(r) {
    if (r.instagram_url && r.youtube_status === 'public') return badge('live on both', 'fo-badge--ok');
    if (r.youtube_status === 'public') return badge('public on YouTube', 'fo-badge--ok');
    if (r.youtube_status === 'scheduled') return badge('scheduled', '');
    if (r.youtube_status === 'private') return badge('private on YouTube', 'fo-badge--warn');
    if (r.status === 'sample') return badge('sample', 'fo-badge--muted');
    return badge('made, not uploaded', 'fo-badge--muted');
  }

  function load(force) {
    if (X.log && !force && Date.now() - X.at < 120000) return Promise.resolve();
    return getJSON(RAW + 'log.json').then(function (j) {
      X.log = j; X.at = Date.now(); X.err = null;
      var last = (j.reels || []).slice(-1)[0];
      if (!last) return;
      return Promise.all(['brief', 'learn', 'meta'].map(function (k) {
        return getJSON(fileUrl(last, k + '.json')).then(function (v) { X.day[k] = v; }, function () { X.day[k] = null; });
      }));
    }, function (e) { X.err = e.message; });
  }

  function view(page) {
    var T = U.tabs('reels', [['latest', 'Latest reel'], ['all', 'All reels & results'], ['learning', 'What it is learning'], ['trends', 'Trend data used'], ['setup', 'Setup & controls']]);
    page.innerHTML = U.hello('Reels engine', 'Up to 5 cinematic reels a day for YouTube Shorts and Instagram Reels · learns from views and reach') + T.html + '<div id="rl"><div class="fo-loading"><div class="fo-spin"></div><div>Reading the engine’s log…</div></div></div>';
    U.wireTabs(page, 'reels');
    load().then(function () { paint($('#rl'), T.cur); });
  }

  function paint(body, tab) {
    if (X.err && !X.log) {
      body.innerHTML = card('No reels yet', '', '<p class="fo-hint">The engine has not made its first reel yet (' + esc(X.err) + '). Start it from GitHub: ' + ext(RUN, 'Actions → Reels engine → Run workflow') + '.</p>');
      return;
    }
    var reels = (X.log.reels || []).slice().reverse(), last = reels[0];
    if (tab === 'latest') {
      if (!last) { body.innerHTML = '<div class="fo-empty">No reels yet.</div>'; return; }
      var meta = X.day.meta || {}, yt = meta.youtube || {}, ig = meta.instagram || {};
      body.innerHTML = '<div class="fo-grid fo-grid--2">' +
        card('Latest reel', dm(last.date) + (last.slot ? ' · reel ' + last.slot : '') + ' · ' + (FMT[last.format] || last.format),
          '<video controls playsinline preload="metadata" poster="' + esc(fileUrl(last, 'thumb.jpg')) + '" style="width:100%;max-width:360px;aspect-ratio:9/16;border-radius:14px;background:#111;display:block;margin:0 auto" src="' + esc(fileUrl(last, 'reel.mp4')) + '"></video>' +
          '<p class="fo-hint" style="text-align:center;margin-top:8px">' + ext(fileUrl(last, 'reel.mp4'), 'Open the video') + ' · ' + ext(fileUrl(last, 'reel-ig.mp4'), 'Instagram cut') + '</p>') +
        card('About this reel', '', U.kv('Status', status(last)) + U.kv('Hook', esc(last.hook || '')) + U.kv('Format', esc(FMT[last.format] || last.format) + (last.exploring ? ' ' + badge('testing a new idea', '') : '')) +
          U.kv('Why today', '<small>' + esc(last.idea || '') + '</small>') + U.kv('Song', esc(last.song || '')) +
          U.kv('YouTube title', esc(yt.title || last.youtube_title || '')) + U.kv('Instagram caption', '<small style="white-space:pre-line">' + esc(ig.caption || '') + '</small>') +
          U.kv('Sources', (last.sources || []).map(function (s, i) { return ext(s, 'source ' + (i + 1)); }).join(' · ') || '<span class="fo-hint">none needed</span>') +
          U.kv('Links', [ext(last.youtube_url, 'YouTube'), ext(last.instagram_url, 'Instagram')].filter(Boolean).join(' · ') || '<span class="fo-hint">not uploaded yet</span>') +
          '<p class="fo-hint" style="margin-top:10px">Every reel shows the logo, WhatsApp number and website, takes property facts only from the business facts file, and never calls breakfast or the shuttle free.</p>') + '</div>';
    } else if (tab === 'all') {
      body.innerHTML = card('All reels', reels.length + ' made', table(['Day', 'Format', 'Hook', 'Status', 'YouTube views', 'Watch %', 'Instagram reach', 'Shares + saves', 'Beat median?'], reels.map(function (r) {
        var m = r.metrics || {}, y = m.youtube || {}, i = m.instagram || {}, sc = r.score || {};
        return [dm(r.date), esc(FMT[r.format] || r.format), '<small>' + esc(r.hook || '') + '</small>', status(r), n0(y.views), y.avg_view_pct == null ? '—' : Math.round(y.avg_view_pct) + '%', n0(i.reach || i.views),
          n0((y.shares || 0) + (i.shares || 0) + (i.saved || 0)), sc.win == null ? '<span class="fo-hint">after 48 h</span>' : sc.win ? badge('yes', 'fo-badge--ok') : badge('no', 'fo-badge--muted')];
      }), 'No reels yet.', [4, 5, 6, 7]) + '<p class="fo-hint">Results are read every morning. A reel counts once it is 48 hours old; it “wins” when its reach beats the median of the reels before it.</p>');
    } else if (tab === 'learning') {
      var L = X.day.learn || {}, lb = L.leaderboard || {};
      var dims = [['format', 'Formats'], ['topic', 'Topics'], ['song_source', 'Song source'], ['length', 'Length'], ['hour', 'Posting hour (IST)']];
      body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>How it learns:</b> every reel is labelled (format, topic, song, length, hour). Each morning the engine reads views and reach, then picks today’s format by Thompson sampling: winners get picked more, every option keeps a chance, so new ideas are still tried. On Sundays Claude compares the best and worst reels and rewrites the playbook the writer follows.</div>' +
        card('Today’s choice', L.measured_reels ? L.measured_reels + ' reels measured so far' : 'no results yet: still exploring', U.kv('Format', esc(FMT[L.format] || L.format || '—')) + U.kv('Length', esc(L.length || '—') + (L.length_seconds ? ' (' + L.length_seconds.join('–') + ' s)' : '')) + U.kv('Post at', L.post_hour_ist ? L.post_hour_ist + ':00 IST' : '—')) +
        '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + dims.map(function (d) {
          return card(d[1], 'wins / losses', table(['Option', 'Wins', 'Losses', 'Win rate'], (lb[d[0]] || []).map(function (x) { return [esc(FMT[x.value] || x.value), x.wins, x.losses, Math.round(x.rate * 100) + '%']; }), 'No measured reels yet.', [1, 2, 3]));
        }).join('') + '</div>' +
        card('Best reels so far', '', table(['Day', 'Format', 'Hook', 'Reach'], (L.best_reels || []).map(function (r) { return [dm(r.date), esc(FMT[r.format] || r.format), '<small>' + esc(r.hook || '') + '</small>', n0(r.reach)]; }), 'Results start 48 hours after the first upload.', [3]));
    } else if (tab === 'trends') {
      var B = X.day.brief || {}, ig2 = B.instagram || {};
      body.innerHTML = ((B.missing || []).length ? '<div class="fo-note" style="margin-bottom:14px"><b>Not available for this reel:</b> ' + B.missing.map(esc).join(' · ') + '</div>' : '') +
        '<div class="fo-grid fo-grid--2">' +
        card('Top Ujjain & Mahakal Shorts', 'last 14 days, YouTube', table(['Title', 'Channel', 'Views'], (B.youtube_top_shorts || []).slice(0, 12).map(function (v) { return [ext(v.url, v.title), esc(v.channel), n0(v.views)]; }), 'Needs the YouTube key (Setup).', [2])) +
        card('Trending songs on Instagram', 'Meta’s Audio API', table(['Song', 'Artist', 'OK for ads'], (ig2.trending_songs || []).concat(ig2.matched_songs || []).slice(0, 15).map(function (s) { return [esc(s.title), esc(s.artist || ''), s.ads_ok ? badge('yes', 'fo-badge--ok') : badge('no', 'fo-badge--muted')]; }), 'Needs Instagram connected (Setup).')) +
        card('Ujjain news, last 3 days', '', table(['Headline', 'Source', 'Day'], (B.news || []).slice(0, 10).map(function (n) { return [ext(n.url, n.title), esc(n.source || ''), esc(n.date || '')]; }), 'No news file this run.')) +
        card('Top #ujjain / #mahakal reels', 'Instagram hashtag search', table(['Caption', 'Likes'], (ig2.top_posts || []).slice(0, 10).map(function (p) { return [ext(p.url, (p.caption || '').slice(0, 90) || 'reel'), n0(p.likes)]; }), 'Needs Instagram connected (Setup).', [1])) + '</div>';
    } else {
      var B2 = X.day.brief || {}, miss = (B2.missing || []).join(' ');
      var yt2 = reels.some(function (r) { return r.youtube_id; }), ig3 = reels.some(function (r) { return r.instagram_id; }) || !/Instagram/.test(miss);
      var steps = [
        ['YouTube uploads', yt2, 'You approve upload access once in Google for the AP Villas and Resorts channel. Until then reels are made and kept here, not uploaded.'],
        ['YouTube trend search', !/YT_API_KEY/.test(miss), 'A free YouTube Data API key (Google Cloud), saved as the repo secret YT_API_KEY.'],
        ['Instagram posting and trending songs', ig3 && B2.instagram, 'Instagram must be a Business or Creator account linked to a Facebook Page; you approve access once in Meta.'],
        ['Stock video for mood shots', false, 'A free Pexels API key, saved as the repo secret PEXELS_API_KEY (lamps, bells, aarti flames; licence allows ads, no credit needed).'],
        ['Licensed music library', false, 'Optional: 20–30 tracks from the YouTube Audio Library (free, no copyright claims). Until then the engine composes its own music.'],
        ['Your own clips', false, 'Short steady phone videos (rooftop at dusk, rooms, Harsiddhi lamps, Ram Ghat) make reels look real. Send them in the chat.'],
      ];
      body.innerHTML = card('What is connected', '', table(['Piece', 'State', 'What it needs'], steps.map(function (s) { return ['<b>' + esc(s[0]) + '</b>', s[1] ? badge('connected', 'fo-badge--ok') : badge('not yet', 'fo-badge--warn'), '<small>' + esc(s[2]) + '</small>']; }), '')) +
        '<div style="margin-top:14px"></div>' + card('Controls', '', U.kv('Run now', ext(RUN, 'GitHub → Actions → Reels engine → Run workflow')) +
          U.kv('Daily schedule', 'Repo variable <code>REELS_ON</code> = true turns on 5 reels a day, posting at 07:00, 11:00, 14:00, 18:00 and 21:00 IST. <code>REELS_PER_DAY</code> (1–5) lowers it') +
          U.kv('Publishing mode', 'Repo variable <code>REELS_MODE</code>: <b>private</b> (default: YouTube private, nothing on Instagram) · <b>scheduled</b> · <b>public</b>. Public posting starts only on your word.') +
          '<p class="fo-hint">Nothing on this page uploads, posts or spends. Paid ads stay with you.</p>');
    }
  }

  U.VIEWS.reels = view;
})();
