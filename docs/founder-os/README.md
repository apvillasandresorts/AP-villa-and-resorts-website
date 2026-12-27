# AP Villas Founder OS

Private command center for the founder at **www.apvillasandresorts.in/founder/** (one "Admin login" link in every footer opens **/admin/**, the door page for Founder OS, the staff manager, the caretaker app and AP Apeiron).
Not in the site navigation, not in the sitemap, `noindex`, blocked in robots.txt, strict Content-Security-Policy (vercel.json).

## Architecture (what really exists)
| Layer | What | Where |
|---|---|---|
| Portal (front end) | Static HTML/CSS/JS, no third-party scripts, own SVG charts | `founder/` (`app.js`, `charts.js`, `metrics.js`, `founder.css`) |
| API + jobs (back end) | Extra files in the existing e-check-in Apps Script project, routed from `doPost` for actions starting `f.` | `docs/founder-os/FoCore.gs`, `FoData.gs`, `FoInsights.gs`, plus `founder/metrics.js` pasted as `FoMetrics.gs` and `founder/insights.js` as `FoInsightsLib.gs` |
| Database | Private Google Sheet **"AP Villas Founder OS — Data"** (owned by apvillasandresorts@gmail.com) | tabs: Users, Audit, Properties, Channels, Guests, Bookings, Payments, History, Exceptions, Imports, Blocks, Expenses |
| Source data | The real e-check-in sheet (read only) | synced hourly by `foHourly` |
| Email | Gmail via Apps Script `MailApp` (sign-in codes, alerts) | ~100 emails/day |

The website has no booking engine or payment gateway code; bookings arrive by WhatsApp/phone, OTAs and e-check-in.
OTA live APIs are not connected (partner-only). OTA data comes in through **CSV import** (idempotent).
GA4 tag is installed on the site; GA4 *reporting* is not connected yet (phase 6).

## Suites inside a villa (Rudrangan: Classic / Deluxe / Supreme)
Rudrangan Suites is let as three separate suites (content/business-facts.json → units). Each Rudrangan booking can be allotted to one suite
(Bookings tab, last column `unit`: '' = not allotted yet, or `classic` / `deluxe` / `supreme`; keys in `FO_UNITS`, FoData.gs and founder/app.js).
- **Where:** booking drawer (suite toggle), All bookings (suite badge + "Any suite" filter, CSV column), Calendar (one row per suite + "Suite not allotted"),
  Operations center ("suites this week" board), Today actions (stays in the next 2 weeks without a suite), search, AP Brain (`update_booking` with `unit`).
- **Action:** `f.booking.unit` (manager): sets only the suite, refuses a suite already held by an overlapping stay, writes History `unit_allotted`.
- **Overlaps:** for a villa with suites, two stays clash only in the same suite, or when all three suites are taken that night; a maintenance block closes every suite.
  E-check-in / OTA imports arrive unallotted; the hourly sync never clears an allotment.
- **Install:** paste the new FoCore.gs, FoData.gs and FoBrain.gs, then Deploy → Manage deployments → edit → New version. Until then the portal shows the
  toggle but saving says the server update is needed.

## Calendar: one row per stay, clashes, Move / allot (Dec 2026)
- **Calendar:** stays that share nights get their own rows, so every stay can be seen and tapped on a phone. Rows past what a villa holds are marked
  red ("Same nights · tap to move"); a card above the calendar lists every upcoming stay that clashes, each with **Move**. Tap a date for every stay that night.
- **Move / allot** (booking drawer, clash card, night list): shows every villa, suite and unit as free / taken / full / blocked for the stay's dates.
  Moving between villas uses `f.booking.save` (property_id + unit; the server still refuses a taken place); a suite or unit change in the same villa uses `f.booking.unit`.
- **Units for any villa:** a villa without named suites whose Units setting (Properties tab, Channels → Inventory, or tap the villa name on the calendar, founder only)
  is 2 or more gets units `1`…`N` (`foUnitsOf_` in FoData.gs, `unitsOf` in founder/app.js): two stays may then share a night, each can be allotted a unit.
  Units = 1 keeps the villa let whole. **Install:** paste the new FoData.gs and deploy a new version; until then a second overlapping stay in such a villa is refused and unit allotment says the server update is needed.

## Fix payments on a booking · `founder/payedit.js` + `docs/founder-os/FoPayEdit.gs` (25 Dec 2026)
Booking → **Fix payments** (or **Edit** on a payment row): change the amount, date, method or reference of any payment or refund, remove a wrong row, add a missing one, and correct the booking amount or discount, with the new Collected and Balance shown before you save. Why: the guest's "amount paid" on the e-check-in form becomes a payment row, and a typo there (₹1,23,500 for ₹12,350) could not be fixed before.
- Every change: one row per change in the **PaymentEdits** tab (who, when, before → after as JSON, why, collected and balance before/after, email result), a `payments_fixed` line in the booking history, and the audit log. A removed row is kept whole in **DeletedRecords** (kind `payment`). Optional tick: mark the booking's open amount/payment/refund issues resolved.
- Refused when the payments changed since the sheet opened (another device, the staff app), when refunds would be more than collected, or for a zero amount.
- Email: after a fix, choose "send the corrected details to the guest" or "don't email for this change"; **Preview** shows the exact email with your unsaved changes, **Send a test to me** goes to your own address. **Email guest** on a booking sends the current details any time (for example after Edit booking). Sent with MailApp as "AP Villas & Resorts", reply-to the business Gmail; the email never shows the guest's phone or payment references. The e-check-in sync imports a payment only when it first creates the booking, so a fixed row is never brought back.
- Server: one new file, self-installing (routes `f.payment.list`, `f.payment.fix`, `f.booking.mail`, role manager). Add it as the last file in the Apps Script project; no other file changes. Tests: `tests/founder/backend-payedit.test.mjs`.

## Staff portal (caretaker app, Hindi first) · `staff/` + `docs/founder-os/FoStaff.gs` + `founder/staff-admin.js` (Dec 2026)
Footer "Admin login" → /admin/ → "Staff login" → **www.apvillasandresorts.in/staff/**. Hindi by default, English with one tap (words in `staff/i18n.js`;
add a language by copying the `en` block). `/staff/?demo=1` shows every screen with sample data and saves nothing.
- **Sign-in:** mobile number + a 6–12 digit PIN that the founder types in Founder OS → Staff & Housekeeping → Logins & settings (stored as a PBKDF2 digest with
  the server pepper, never in clear). Staff sessions are separate (`FO_SS_*` Script Properties), so a staff token can never open a founder route. 7 days per phone;
  5 wrong PINs pause that login 15 minutes and email the founder; a new PIN or "turned off" signs the phone out.
- **What staff see:** arrivals today, guests staying, departures, tomorrow and the next 60 days for their villas, and a 30-day calendar, all from the same
  Bookings and Blocks tabs as Founder OS (so both calendars always match). Money: only "₹X to collect", "Paid" or "Paid online", never totals, rates or commission.
  Guest phone: from one day before check-in until check-out (`FO_STAFF.PHONE_DAYS_BEFORE`).
- **Staff actions:** guest arrived / left (booking History `staff_arrived` / `staff_left`, undo the same day); money received in cash or UPI (a normal Payments row,
  `created_by` = `staff:<mobile> <name>`, never more than what is due); WhatsApp introduction and e-check-in link to the guest (opens on the staff phone, Hindi or
  English, nothing is sent automatically); cleaning photos; bills.
- **AI photo check (v2, Dec 23):** each photo gets area, clean / not clean, a 0–100 score and a yes/no list of what is in place (bed made, towels, soap & toiletries,
  water bottles, bin, toilet, basin & mirror, stove, sink, tidy), plus damage (opens a Problem) and guest belongings left behind (founder email). A borderline or
  unsure answer is asked again of the other AI (Gemini ↔ Groq) and the two are combined (a confident 'not clean' wins). The owner can mark a photo as the
  **standard** for a villa area; each new photo of that area is then compared side by side with it (match %, what differs). The phone sends a 64-bit picture
  fingerprint and the file's age: the same photo sent again (≤3 bits apart, 30 days, same villa) or a gallery photo older than 12 h is flagged and counts 0.2 until
  approved. The AI never approves anything: only the owner approves an inspection.
- **Inspections & guest-ready (Founder OS → People & HR → Staff app → Inspections & guest-ready):** the caretaker presses "Cleaning done" per villa/suite once all
  required photos are in (missing photos block it); one inspection per place and day (`StaffInspections`), a double tap never sends twice. The owner approves
  or asks for a correction (reason + areas: only those photos reopen; the caretaker is emailed); the next submission is a new revision, earlier ones are kept.
  Status per place: cleaning pending → in progress → awaiting approval → approved / correction → **guest ready**; an open **critical** problem means
  "maintenance required" until it is marked fixed, even when the cleaning is approved. Problems have severity (low/medium/high/critical) and a category.
  The owner sees a gallery per villa and day, side-by-side compare (standard, earlier or replaced photo) and a 30-day caretaker scorecard (first-time approval,
  corrections, checklist done, ready before 1 PM on arrival days, average AI score, reused/old photos, repeated problems; problems reported never count against them).
- **Cleaning photos:** every villa (each Rudrangan suite on its own) needs photos of its rooms, bathrooms and kitchen each day (counts in Settings). The phone shrinks
  the photo and warns when it is dark or blurry; the server saves it to the Drive folder "AP Villas Staff Photos" and asks a vision model which area it shows and
  whether it is clean (Gemini first, then Groq, the same free keys as AP Brain: `GEMINI_API_KEY` / `GROQ_API_KEY`; optional `GEMINI_VISION_MODEL`, `GROQ_VISION_MODEL`).
  No key or AI off: the staff pick the area and the founder approves. Founder OS shows today's board, Approve / Redo (the staff see the note), and emails a not-clean photo.
- **Daily AI review:** the model also gives each photo a 0–100 "guest-ready" score. Each villa / suite gets a daily score from its required photos
  (best photos per area; approved = 100, not clean ≤ 50, not checked yet = 50, missing = 0) and a "fix these" list from the newest photo of each area
  (a later clean photo clears it). Staff see the score and the fix list with a retake button; Founder OS → Staff & Housekeeping → Daily review shows today
  and the last 14 days. `foStaffHourly_` (in `foHourly`) re-checks photos the AI could not read (3 tries) and, once a day after the review hour (Settings
  `staff_report_hour`, default 19), saves the day to tab StaffReviews and emails the founder the review (Settings `staff_report` on/off).
- **Bills:** menu from the Pure Veg menu card (`staff/menu.js`), services with a typed price, discount, paid by cash / UPI / on the villa bill / later. Numbered
  E-0001… (Settings `staff_bill_seq`), tab `StaffBills`; the PDF is drawn on the phone over the A5 bill book template (`staff/bill-template.jpg`, `staff/bill.js`)
  and shared to WhatsApp with the phone's share button. Bills on the villa bill show on the stay as "bills: ₹X to collect" until collected. Founder can open any bill's PDF or void it.
- **Room-ready checklist per stay:** the founder's list (Settings `staff_checklist`, edited in People & HR → Staff app → Room checklist; default: water
  bottles 2 per guest, towels, linen per bedroom, soap / dispensers / tissue per bathroom, toiletries kit, dustbins, appliances, Wi-Fi card). Quantities follow
  guests, bedrooms and bathrooms. Staff tick it per booking (tab StaffChecks); marking a guest arrived with it unfinished asks first; the evening review lists what is left.
- **People & HR:** the staff app lives in People & HR → "Staff app & housekeeping" (sub-tabs), and each team member's profile has their app access with every
  control (give access, PIN, villas, language, email, on/off, sign out) and what they did. A login linked to a team member stops working when that person is not active.
- **Staff email** (login field `email`): 08:00–12:00 IST work list for the day in their language (arrivals with amount to collect and checklist, departures,
  staying, tomorrow, photos still needed, open problems), the evening cleaning review of their villas, "take this photo again" when the founder sends one back,
  and the guest review form link (`/staff/#review=<booking>`) when they mark a guest as left.
- **Guest review at check-out** (tab GuestReviews): stars, behaviour, how the room was left, house rules broken, damage, keys, items left, would host again,
  said they would return, note. Founder alert when something needs attention. **Relationship & retention** (`foStaffRelationships_`): score 0–100 per guest from
  staff ratings, repeat stays, recency, direct booking; label Loyal / VIP, Good, Watch, Do not rebook; chance to book again is a rule-based ESTIMATE, shown with its reasons.
- **Checkout check:** marking a guest as left with money or bills still due asks to collect first.
- **Problems** (tab StaffIssues): staff report repairs or supplies with an optional photo and "urgent"; the founder is emailed and marks it fixed.
- **Tabs:** StaffLogins, StaffPhotos, StaffBills, StaffChecks, StaffReviews, GuestReviews, StaffIssues (in `FO_TABS`, created on first use). Settings keys: `staff_ai`, `staff_alerts`, `staff_areas`, `staff_bill_seq`.
- **Install:** paste the new `FoCore.gs` and a new file `FoStaff` = `docs/founder-os/FoStaff.gs` (after FoGrowth), then Deploy → Manage deployments → edit →
  New version. Then Founder OS → Staff & Housekeeping → Logins & settings → Add staff login. Until then the staff app says the server is not updated yet.

### Breakfast menu for guests · `breakfast/` + `docs/founder-os/FoBreakfast.gs` (24 Dec 2026)
- Staff app → a stay → **नाश्ते का मेन्यू भेजें** (Send breakfast menu): a WhatsApp message (Hindi or English) with the stay's own link
  `/breakfast/?k=<booking id>.<HMAC>`. The key is signed with the server pepper, so it opens only that booking; the guest page shows the villa,
  dates and first name, never the phone, amounts or other bookings. Sending is written to the booking's history.
- Guest page: pick a morning (check-in day to check-out day; a morning closes at the menu's end time, default 09:00 IST), members, the
  included items (default poha, samosa, jalebi, bread toast; made for every member), tea or coffee per member, extra items with prices (default: extra poha ₹75, samosa (2) ₹50, jalebi ₹100, bread toast ₹60, tea ₹40, extra coffee ₹40, water bottle 500 ml ₹20, 1 litre ₹30, owner's prices 24 Dec 2026), a note.
  One order per stay and morning (tab BreakfastOrders); the guest can change it until the caretaker starts it. The founder gets an email.
- Staff app: today's and tomorrow's orders on top of Today and on each stay; **बनाना शुरू किया** / **परोस दिया**; **नोट लिखें**
  (caretaker notes, kept in History as `staff_note`).
- Founder OS: booking detail → Breakfast orders + Caretaker notes (and "Copy the guest's breakfast link"); bookings list badge; People & HR →
  Staff app → **Breakfast menu**: recent orders and the menu editor (wording guests read, order times, included items, drinks, extra items
  with price and on/off). Settings key `bf_menu`. Owner rule for guest wording: "breakfast orders taken 7 AM to 9 AM", not "free"/"complimentary".
- **Install:** add script file `FoBreakfast` = `docs/founder-os/FoBreakfast.gs` (after FoStaff), then deploy a new version. It hooks into FoCore, FoData and FoStaff itself when the project loads, so no other file changes.

### Guest ID check by the caretaker · `staff/ids.js` + `docs/founder-os/FoGuestIds.gs` + `founder/guest-ids.js` (25 Dec 2026)
- E-check-in saves guests' ID photos in the private Drive folder **AP Villas E-Check-in IDs** (one sub-folder per check-in; the E-Check-in sheet's
  "ID files (Drive)" column points to it). A booking is linked to its check-in by origin (`echeckin` + reference), a later matching check-in
  (duplicate_attempt), or the same OTA booking ID and check-in day.
- Staff app → a stay → **पहचान पत्र (ID)** line (caretaker logins only, his villas only, from the day before check-in to 3 days after check-out):
  the check-in details (main guest, adults, other guests, ID type + last 4), each ID file the guest sent (opened one at a time, never stored on
  the phone) with **साफ़ है / ठीक नहीं** (not clear needs a reason), **ID की फोटो जोड़ें** for a missing ID (camera or gallery, made smaller on the
  phone), and the caretaker's check: **सभी ID मिल गए** or **कुछ ID अभी बाकी हैं** (with whose; the founder gets an email).
- An added photo goes into the check-in's own sub-folder (a check-in without files gets one and its sheet cell is filled; a booking with no
  check-in gets "<booking id> <guest> (staff)" in the same parent). Never shared by link. Tabs `GuestIds` (staff photos + clear / not clear marks)
  and `GuestIdChecks` (each check). Each upload, mark and check is written to the booking's history; each picture opened to the audit log.
- Founder OS: booking detail → **Guest IDs** (check status, check-ins, every file with who added / checked it, all checks); managers and the
  founder open pictures inside Founder OS (`f.ids.img`) and get a link to the private Drive folder. The surveillance login never sees IDs.
- **Install:** add script file `FoGuestIds` = `docs/founder-os/FoGuestIds.gs` as the LAST file, then deploy a new version. It hooks into FoCore,
  FoData and FoStaff itself, so no other file changes. Demo: `/staff/?demo=1` uses made-up sample ID cards.

## Founder Notes · `founder/notes.js` + `docs/founder-os/FoNotes.gs` (26–27 Dec 2026)
Tab **Founder Notes** (Decisions & reports, after Recommendations), **founder only**: a private notebook for advice worth keeping, business decisions and why they were taken, strategies, and every report made for the founder.
- Each note: title, text (up to 19,600 characters, stored across `body` … `body_4` because a cell holds 5,000 here), category (Report, Strategy, Decision, Platform advice, Operations, Marketing, Finance, Idea, Other), tags, where it came from, its date, pinned, and up to 10 links (`links` JSON: `{kind:'pdf', label, file_id}` for a Drive PDF, `{kind:'page', label, url}` for an https page). Created / last edited times and who.
- Search (all words, across title, text, tags, source, link names), category chips with counts, tap a tag to filter, sort by last edited / note date / newest added, pinned notes on top, Copy text, Export CSV (with links).
- Edit made on another device in between is refused (version check), never overwritten. **Remove** keeps the note whole in DeletedRecords (kind `note`); Undo right after, or "Recently removed → Bring back".
- First open saves one note: the Airbnb representative's tips on photos, interior and the six booking strategies (26 Dec 2026), pinned. Setting `notes_seeded` stops it coming back once removed.
- **Reports (PDFs, private):** the PDFs live in the business Google Drive folder **"AP Villas Founder Notes Reports"** (private, never in this public repo; id kept in Settings `notes_folder`, found by name or created on first use). Every PDF in that folder becomes a **Report** note by itself (checked at most every 5 minutes, or with "Check for new reports"). **Open PDF** asks the server for the file (`f.notes.file`, only files a note links to) and opens it on the phone, so it works whatever Google account the phone uses; **Drive** opens it in Google Drive. **Attach a PDF** in the note editor uploads up to 15 MB into the same folder (`f.notes.upload`, PDF only).
  - **To add a report later** (any session with the Drive connector on the business account): upload the PDF into that folder. Optional: add an entry to `founder-notes-index.json` in the folder, or a new small file `founder-notes-index-<anything>.json` (all are read; easier when a tool cannot rewrite a file): `{ "file": "<exact PDF name>", "title", "date": "YYYY-MM-DD", "category", "summary", "tags", "pinned" }`, or for a report that is a page, `{ "key": "<unique>", "url": "https://…", "title", "date", "category", "summary", "label" }`. Each PDF or key is brought in once (Settings `notes_imported`): editing or removing the note is never undone by the folder.
- Tab `FounderNotes`. Routes `f.notes.list` (with `sync: true` to check Drive now) / `.save` / `.pin` / `.delete` / `.restore` / `.file` / `.upload`, role **founder** (managers, viewers, the staff app and the surveillance login get "Your role cannot do this"). Notes are not in `f.data` or AP Brain's context.
- **Install:** add script file `FoNotes` = `docs/founder-os/FoNotes.gs` as the LAST file, then deploy a new version. It installs itself (tab + routes), so no other file changes. Until then the tab says the server update is needed. Tests: `tests/founder/backend-notes.test.mjs`.

## Growth & Strategy (front end `founder/growth.js`, back end `docs/founder-os/FoGrowth.gs`)
Tab "Growth & Strategy" (Analytics group). Real data only; nothing is sent, published or paid for without the founder's own click.
- **Scorecard:** bookings made, direct share, net value, OTA commission (recorded / from Settings rates / "unknown", never guessed), "found us via", repeat guests, partner pipeline, engine states.
- **B2B partners** (tab `Partners`): travel agencies, tour operators, tourism/government bodies, corporates, institutions, associations, event planners.
  Finder = OpenStreetMap via Overpass (`f.growth.partner.find`, cached 6 h, each row links its OSM record). Contact checker (`f.growth.partner.check`) reads the
  organisation's own home + contact/about pages and returns only printed emails/phones with the page they are on. Saving contact details requires a source page.
  Researched starter list: `founder/growth-seed.json` (20 organisations, checked 21 Dec 2026). Proposals are written from content/business-facts.json + the founder's own
  terms (Proposal settings, Settings key `growth_offer`); `[[fill in]]` marks block sending. Send = ONE confirmed recipient per click (`f.growth.proposal.send`, founder only,
  max 20 a day, never to "do not contact", opt-out line added, logged in CrmMessages with contact_type `partner`), or "Open in Gmail" + "I sent it from Gmail".
- **Ad campaigns:** Meta Ads insights read live with Script Properties `FO_META_TOKEN` (system-user token with only `ads_read`) + `FO_META_AD_ACCOUNT` (number without `act_`);
  Google Ads via campaign report CSV import (tab `AdStats`; re-import replaces the same day + campaign). Bookings whose "found us via" mentions an ad are counted from the ledger.
- **Campaign starter:** builds a kit (tracked UTM link, ad text from business facts within Google's 30/90-character limits, keyword ideas from Search Console + watchlist +
  Keyword Planner, negative keywords, start-by dates from Trends & events) and can save it as a *planned* campaign. It never creates or pays for an ad.
- **Search keywords (top 200):** Search Console's top 200 queries (also in Website analytics → Search keywords), labelled by kind (stay, aarti, festival, planning), CSV export,
  Keyword Planner volumes (tab `KeywordVolumes`, CSV import, UTF-16 handled). OTAs do not publish the searches behind bookings; the page says so instead of estimating.
- **Contact people** (tab `PartnerContacts`): "Find people on their website" (`f.growth.people`) reads the organisation's own team / leadership / about / contact pages
  (same site only, max 6 pages, 60 checks an hour) and lists names printed next to a role word (director, manager, head, sales, HR, admin, travel desk…), with the page.
  Saving a person needs that page; "Save as main" makes them the partner's POC (and its email when the person has one). No names are guessed or bought.
- **Record book** (tab `PartnerLog`, `f.growth.log`): every call, WhatsApp, meeting, visit, email in/out and note per partner, with outcome and next step/date. An incoming
  email moves the stage to `replied`, a meeting to `meeting`; the next step shows on the partner and in "Next 7 days". Sent proposals (CrmMessages) appear in the same history.
- **Follow-up engine** (Outreach queue, computed by `foGrowthQueue_`): first proposals for prospects with a checked email, then follow-up 1 at +5 days and follow-up 2 at
  +12 days after the last email, then it stops. Any reply, meeting, partner, not-a-fit or do-not-contact stops it. Each item is one tap to a pre-written draft; the founder
  still sends each one himself (DPDP consent rules and Gmail's spam limits are why sending stays personal). "Check Gmail for replies" (`f.growth.replies`) searches the
  AP Villas inbox for mail from each contacted partner's domain (exact address for Gmail/Yahoo etc.) since the first email and logs it; it only reads.
- **Plan & research:** analysis of the market from 15 sourced facts (checked 21 Dec 2026), a prioritised 8-step plan with who does it and what to measure, live counts.
- **Install:** replace `FoCore` (5 new tabs + routes hook) and add the file `FoGrowth` = `docs/founder-os/FoGrowth.gs`, then Deploy → New version. For the reply check,
  add `"https://www.googleapis.com/auth/gmail.readonly"` to `oauthScopes` in appsscript.json, run `foGrowthAuthorize` once in the editor and approve
  read-only Gmail access, then deploy again (the check uses the Gmail API with that read-only scope, never full Gmail access). Until then the scorecard, search keywords, plan and campaign
  starter work and the other sections show these steps.

## Security
- Factor 1: passphrase (PBKDF2-HMAC-SHA256, per-user salt, server-side pepper in Script Properties). First sign-in: email code, then choose a passphrase.
- Factor 2: 6-digit email code every sign-in, secure random, stored only as an HMAC digest in the server cache; 5-minute expiry, one-time, 5 tries, 60 s resend cooldown, max 6 codes/hour, never in logs or URLs.
- Wrong passphrases: sign-in pauses after 8 in an hour and the founder is emailed.
- Sessions: random 256-bit token, stored server-side as a keyed digest; a device stays signed in up to 24 h (owner, 19 Dec 2026); rotated every 15 min; revocable ("sign out everywhere"). Browser keeps it in `localStorage`, shared by its tabs. Trusted device: after an email code, the same browser signs in with the passphrase alone for 24 h (keyed digest `FO_D_*`; ended by a passphrase reset or "sign out everywhere").
  Apps Script cannot set cookies for the website domain, so HTTP-only cookies are not possible; the token is sent in the request body (no CSRF exposure because no cookies are used), and XSS is limited by the strict CSP and escaping of all data.
- Account settings (`FoAccount.gs` + `founder/account.js`, Dec 2026), Settings → Security:
  - **Change passphrase with an email code** (no current passphrase): 6-digit code to the account's own email, 10 min, one use, 5 tries; other devices are signed out, this one stays; the account is emailed.
  - **Face ID / fingerprint sign-in (passkeys, WebAuthn)**: "Add this device" makes a passkey on the phone/laptop; the sign-in screen's "Sign in with Face ID / fingerprint" then needs only the device's fingerprint, face or screen lock (user verification required). Only the public key, its id, a label and a counter are kept (Script Properties `FO_PK_*`); ES256 and RS256 are verified in Apps Script with BigInt maths. Works only on www.apvillasandresorts.in (not on Vercel previews). A counter that does not go up is refused and emailed (possible copied key). The founder can remove anyone's passkey. Local preview / tests: Script Property `FO_PASSKEY_LOCALHOST` = `1` also allows `localhost`.
  - Install: add script file `FoAccount` with `docs/founder-os/FoAccount.gs` (after `FoStaff`), then deploy a new version.
- Every API action checks the session and the role (founder / manager / viewer). Audit log in the Audit tab and in Settings.
- Script Properties (never in the repo): `FO_FOUNDER_EMAIL`, `FO_PEPPER`, `FO_DATA_ID`, `FO_LAST_SYNC`, sessions `FO_S_*`.

## Install / update (Apps Script editor, project "AP Villas E-Check-in")
1. Project Settings → Script properties → add `FO_FOUNDER_EMAIL` = the founder's login email.
2. Add script files `FoCore`, `FoData`, `FoMetrics`, `FoInsightsLib`, `FoDesk`, `FoInsights`, `FoMarket`, `FoSearch`, `FoSignals` with the contents of `docs/founder-os/FoCore.gs`, `docs/founder-os/FoData.gs`, `founder/metrics.js`, `founder/insights.js`, `founder/desk.js`, and `docs/founder-os/FoInsights.gs`, `FoMarket.gs`, `FoSearch.gs`, `FoSignals.gs` (later also `FoGrowth.gs` as `FoGrowth`) (keep this order: libraries before the files that use them).
3. In `Code.gs` `doPost`, right after `const body = JSON.parse(e.postData.contents);` add
   `if (String(body.action || '').indexOf('f.') === 0) return json_(foApi_(body));`
4. Save, run `foSetup` once (creates the data sheet, founder user, villas, channels, hourly trigger, first sync).
5. Deploy → Manage deployments → edit → New version → Deploy (same URL).
6. Open /founder/, sign in with the founder email and an empty passphrase, enter the emailed code, choose a passphrase.

## Metric rules (one dictionary: `founder/metrics.js`)
Inventory unit = villa-night (5 whole villas). Stay-date metrics spread each booking's net accommodation revenue evenly over its nights.
Booking value ≠ revenue ≠ cash. Taxes excluded only when recorded. Cancelled: counted in booking value and cancellation rate, never in occupancy/ADR. Kept fees reported separately. Blocks reduce available nights. Void = excluded everywhere.
Commission: recorded → estimated from the channel rate set in Settings → "unknown" (never guessed). Contribution margin is unavailable until costs are recorded.
E-check-in rows have no real booking date: the submission time is stored as a proxy (`created_basis`) and left out of lead time.

## Tests
`node --test tests/` runs the real backend code against in-memory Google services (`tests/founder/gas-mock.mjs`), the metric dictionary and public-site checks.
Local preview with sample data: `node tests/founder/dev-server.mjs` → http://localhost:3100/founder/ (sign-in codes print in the terminal).

## Scheduled work (no extra trigger)
`foHourly` (hourly trigger created by `foSetup`) syncs e-check-ins and, once a day after 07:00 IST, runs `foDailyIfDue_`:
daily snapshot (on-the-books 7/30/60/90 days, YTD, receivables), due reports (daily brief; weekly on Mondays; monthly on the 1st;
quarterly on 1 Jan/Apr/Jul/Oct; annual on 1 Jan) saved as HTML + PDF in the private Drive folder "AP Villas Founder OS Reports",
and chart refresh marks. Idempotent per report type + period; failed steps are logged in the Jobs tab and retried next hour.
Reports are emailed only for the types the founder ticks in Settings → Report delivery (default: none).

## Live Pricing Desk (Pricing & market)
Engine `founder/desk.js` (= `FoDesk.gs`), back end `docs/founder-os/FoSignals.gs`. For Rudrangan Suites (6 adults, 3 BR) and AP Suite (4 adults, 2 BR).
- **What it gives:** a NET price per night (what AP Villas keeps) for tonight and the next 90 nights, the price to enter on each channel
  (OTA prices grossed up for commission: Airbnb 15%, Booking.com 15%, MakeMyTrip 18%; direct 5% below the lowest OTA price, never below net),
  a ₹ waterfall of every step, confidence 0–100, and a time-of-day ladder for unsold nights tonight/tomorrow (S1 00:00–10:30 … S4 20:00–24:00).
- **Market-only by default (owner rule, 25 Oct 2026):** prices start from the published "from" price (or your base setting) and move only with
  competitor prices/sell-outs, search and website demand, the calendar, holidays, events and weather. Your booking history (realised rates, season,
  pace, own compression) is NOT used, because the ledger can hold test or typo entries. Settings → Market → "Use my booking history" turns it back on;
  even then a realised rate above 2× the published price is ignored as a data error.
- **Guardrails:** floor 75% and ceiling 3× of the published "from" price (4× in mega events), ±12% per day vs the previous recommendation
  except hard events, never moves on a single stale signal. Recommendations only: nothing changes OTA prices.
- **Signals (18):** own data (pace, compression, seasonality), competitor prices/sell-outs/hotel index/reputation (Rate check, extranet CSV,
  owner-run `/pricing-scan`), Hindu calendar (astronomy-engine, sunrise in Ujjain), Google public holidays, weather (MET Norway, CC BY 4.0),
  search (Search Console, Trends free tier), website (GA4), expected arrivals (model, see below), and public news (school breaks, events, temple notices, travel, footfall).
  Each row has source_url, fetched_at and for_date; past its freshness limit a signal fades, at 2× it counts for nothing and shows as expired.
- **Comp set:** top 10 by similarity (size 30, whole home 15, distance 20, price band 15, rating 10, amenities 10), at least 3 hotels,
  re-ranked weekly; a member is replaced only after a challenger leads by 10+ points for 2 weeks. Pin/exclude in the portal. Changes logged (CompChanges).
- **Hourly (`foDeskHourly_` in `foHourly`):** recompute 2 villas × 90 nights, store only changed nights (Recommendations), alerts by email
  (price move >10%, competitors >60% sold out while unsold, expired signal; de-duplicated), and the 07:00 "Price to set today" brief.
- **Learning:** Accept/Override in the portal (PriceDecisions, override needs a reason); Performance tab compares past recommendations with what sold.
- **Feeds:** `.github/workflows/signals-auto.yml` (every 6 h, no AI: weather, holidays, calendar → `f.m.signals.import`),
  `.github/workflows/pricing-intel.yml` (daily 06:30 IST with Claude: public news signals + 30-day Outlook, see `content/pricing-intel-instructions.md`).
  Both need the `FOUNDER_OS_KEY` secret and skip without it.
- **Signal `arrivals` (Dec 2026): expected arrivals in Ujjain**, next 90 nights, sent by `signals-auto.yml` with the others (rows pinned to the
  week start, so one set a week). `scripts/signals/arrivals.mjs` = a MODEL, labelled ESTIMATE, never a count: people per day (low–high range)
  split rail / road / air, scaled from public figures in `scripts/signals/arrivals-reference.json` (temple committee 2025 count, AAI Indore airport
  FY26, open rail timetable for Ujjain Jn, Simhastha 2016 rail share; each with source URL and date; modelling choices marked ASSUMPTION) and
  shaped by weekday, month, Hindu calendar, holidays and school breaks. Full detail per day in `research/arrivals.json` (local, not committed).
  The desk receives the index vs a normal day of the same weekday and uses only the part the calendar/holiday signals have not priced in,
  weight 0.4, capped ±6% (`caps.arrivals`).
- **Model refinements (Dec 2026, desk settings `model`):** scan prices far off a competitor's own usual price, after the night's market-wide move,
  are not used (`trim`, 0.45×–2.2×); each weekday's level is learned for unscanned nights (`weekday`); low–high bands from the measured forecast
  error / ladder spread, reaching up to the market median in fill mode (`bands: 'calibrated'`, or `'fixed'`).
  `node scripts/pricing-backtest.mjs` compares recommended vs achieved prices on a FICTIONAL sample market (`--set '{"model":{"trim":false}}'` to compare).

### Fill mode (default since 26 Oct 2026): the price that sells
Owner goal: 100% occupancy, so the price is no longer "base × factors". For each night the engine builds the **market ladder** (every comparable
stay still open, guest prices, cheapest platform, size-adjusted by bedrooms^0.6; or the forecast ladder when fewer than 3 were checked) and reads
off the price where the **chance to sell** reaches a target: 90% tonight, 82% within 3 days, 72% within 2 weeks, 62% within 45 days, 55% beyond;
tonight climbs 90 → 98% through the day (S1–S4) so the price steps down in the evening. **Demand pressure** (× each): market sell-out vs normal,
calendar & festivals, search/web/news demand, Google searches for Ujjain stays (Trends), weather, competitors raising/cutting, a night priced above
nearby nights, our other villas booked. The waterfall shows Market median → Sell target → each pressure factor. Floor = Settings `fill.min_net`
per villa (0 = 35% of the published price), so ₹2,000 is possible; cuts apply at once, rises are limited to +12%/day. The card shows ≈% chance
to sell and a price ladder (50/70/80/90/95%). **Confidence** = comparable prices for the night 32%, freshness 16%, measured forecast accuracy 16%,
market agreement 12%, availability seen 12%, live demand signals 12%. 100% is not possible for a prediction; it rises as the bots check each
night (now 3× a week) and the accuracy history grows. `mode: 'classic'` in desk settings restores the old method.

## Search demand (Google Trends, Wikipedia, Autocomplete)
`.github/workflows/search-demand.yml` (06:15 and 18:15 IST, 3 attempts) runs `scripts/search-demand/run.mjs`:
- **Signal `search_market`** for the next 45 nights: stay-intent searches ("hotels in ujjain", "ujjain hotel"…) 60%, pilgrimage searches
  ("mahakal darshan", "mahakaleshwar", "ujjain"…) 25%, Wikipedia readers of the Ujjain/Mahakaleshwar articles 15%, last 7 days vs the 8 weeks
  before; full weight for nights within 7 days, fading to 20% at 45 days; a 3-day rise adds up to 8% for the next week.
- **SEO & marketing → Ujjain searches:** Trends top and rising searches around Ujjain (24 h and 7 days), each keyword's daily curve on one
  scale ("ujjain hotel" average = 100), Google Autocomplete phrases, exact Wikipedia readers per day, and estimated searches/day once the
  Keyword Planner monthly figure for "ujjain hotel" is entered (ESTIMATE). Google publishes no exact daily search counts for any keyword.
- Sources: trends.google.com data endpoints (robots.txt allows them), suggestqueries.google.com (no robots.txt), Wikimedia REST pageviews
  API (official); SerpApi google_trends only as a backup. Stored in SearchKeywords / SearchExtra (60 days) via `f.m.searchkw.import`.

## Market bots (competitor prices, every platform, fully automatic)
`.github/workflows/market-bots.yml` runs `scripts/market-bots/run.mjs` on GitHub at 08:10 and 18:10 IST (nothing on the owner's Mac).
- **Page bots** (`scripts/market-bots/bots/`): Airbnb (listing pages), Booking.com (dated search + hotel pages), Agoda, OYO, Cleartrip
  (city page + dated property pages), EaseMyTrip and Trip.com (discovery / known links), StayVista (sitemap watch). Every URL is checked
  against the site's robots.txt (RFC 9309) first; honest user agent `APVillasPriceBot`; no login; no CAPTCHA solving; 5–8 s between pages;
  ~40 pages per platform per run; a challenge, 403 or 429 stops that platform and shows "blocked" in Signal health.
- **APIs** (`scripts/market-bots/apis/`): Google Hotels via SerpApi (free 250 searches/month, secret `SERPAPI_KEY`) for MakeMyTrip,
  Goibibo, Expedia and every OTA Google compares; Apify (free $5/month, secret `APIFY_TOKEN`) for Airbnb discovery (Mondays) and as the
  Booking.com fallback; Booking.com Demand API and Agoda affiliate API switch on when approved (secrets `BOOKING_AFFILIATE_ID`,
  `BOOKING_API_TOKEN`, `AGODA_SITE_ID`, `AGODA_API_KEY`).
- **Nights checked:** AM = tonight, tomorrow, the coming Saturday, the next high-demand night; PM = the coming Friday, the next two
  Saturdays, further high-demand nights (from the calendar/holiday/event signals, `f.m.compset`). Owner rule 26 Oct 2026: every night 2–45 days
  out gets a real check 3× a week: a night is due when its distance from today ≡ 0, 3 or 5 (mod 7), ~19 a day: 3 in the AM run, 3 in the PM
  run, the rest in the 2-hourly runs (which first retry any bot that failed today, then "sweep" their share of due nights).
- **Into the Founder OS:** competitors (links on every platform merged, distance from map coordinates, ratings) and dated observations
  (price or sold out, per platform) via `f.m.market.import`; one row per bot per run in the BotRuns tab via `f.m.bots.report`.
- **Engine use (desk.js):** a competitor's price = the guest's cheapest available platform; sold out only when every platform is full;
  parity spread; percentiles; unchecked nights get a labelled half-weight estimate from nearby nights of the same kind; momentum from
  repeat scans of the same night (±5%); like-for-like demand-spike detection (3+ competitors ≥20% above their own norm, or half sold out)
  with alerts; our direct price's position in the market.
- Tests: `tests/market-bots.test.mjs` (page-reading rules on real page text, robots.txt, night planning). Dry run: GitHub → Actions →
  "Market bots" → Run workflow → tick "Dry run".

## Competitor forecast and market analytics (desk.js)
- **Forecast** (`FoDesk.forecast`): for every night of the next 90, the comp set's likely median price and middle range, the expected price
  nearer the date, and the chance competitors sell out. Model (`marketModel`): each competitor's normal weekday and Fri/Sat price; reaction to
  calendar strength (Hindu calendar, holidays, events, school breaks) learned from nights seen (default 60% until 3 strong nights are seen);
  price drift per day as nights get closer (repeat scans); sell-out rates by night type and lead time. Accuracy (`forecastAccuracy`):
  each checked night is forecast without its own prices and compared (median absolute error). Unchecked nights are priced against the
  forecast at half weight, labelled "Market (forecast)". Portal: Pricing & market → Forecast.
- **Analytics** (`marketAnalytics`, all competitors, next 14–90 nights): segments (2 BR / 3+ BR homes, hotels), platforms (how often each is
  the guest's cheapest, premium vs cheapest), price index over time, weekday and lead-time profiles, leaderboard (price moves, sell-outs,
  platform spread). Portal: Pricing & market → Analytics.

## News (live, relevant only)
`.github/workflows/news.yml` every 2 hours runs `scripts/news/run.mjs`: GDELT DOC 2.0 API (open news database, English + Hindi Indian
outlets; retried with backoff when rate-limited) and publishers' own RSS feeds (Free Press Journal, Times of India Indore, Dainik Bhaskar),
robots.txt checked; Google News RSS is not used (its robots.txt disallows /rss). Backup once a day: Google News via SerpApi when GDELT
refused. `scripts/news/classify.mjs` keeps stories about Ujjain / Mahakal / Simhastha (and Indore/MP travel, weather, festivals, safety),
drops other Kumbh cities, labels category, impact (temple schedule changes, closures, record crowds = high) and demand direction.
Only headline, source, link, date and a short feed summary are stored (News tab). New high-impact stories are emailed once.
Portal: Pricing & market → News, and "News that matters" on Today.

## Google Cloud project (since 25 Oct 2026)
The Apps Script uses its own standard Cloud project **"AP Villas Founder OS"** (ID `ap-villas-founder-os`, number 38817203894, no billing),
because the hidden default project cannot switch on the Search Console API. Enabled APIs: Google Search Console API, Google Analytics Data API, **Google Drive API** (needed by the e-check-in ID uploads; missing from
25 to 26 Oct 2026, which made check-ins with ID photos fail).
Sign-in screen (Google Auth Platform): External, **In production**, owner account only, home page + policies.html, domain apvillasandresorts.in, no logo
(a logo would require Google verification). If the project is ever changed again, enable those three APIs there and run `foHealthCheck` → Allow.

## E-check-in reliability (26 Oct 2026)
The guest form (`assets/js/checkin.js`) sends through our own domain (`/api/fo` relay) with script.google.com as fallback, 3 automatic retries,
the same reference each time (the server answers "duplicate" instead of storing twice). The server waits up to 30 s for the script lock shared
with Founder OS jobs, then saves anyway. A photo the phone cannot read or a PDF over 2.5 MB is skipped and the guest is asked to send that file
on WhatsApp; if nothing can be sent, a one-tap WhatsApp message with all details is offered. Test rows: run `ciDeleteTestEntries` in the editor
(rows whose main guest starts with "TEST"; ID folders to Drive Trash).

## Blog engine (CRM → Blog engine)
Daily (and "Find new ideas") `foBlogSuggest_` in FoSearch.gs ranks events ahead, Google Trends around Ujjain and Search Console near-wins, leaves out what is already covered or waiting in an open draft and keeps 8 ideas. The score compares ideas; it does not promise traffic. Accept (founder only) sets the topic to `approved`; `.github/workflows/blog-queue.yml` checks with the automation key each time the market, news, signals or search jobs finish (about every 2 hours; its own cron is best effort) and starts `blog.yml`: writer → photo agent → validator and fact review → auto-merge only if everything passes (the click is the approval for that one post). Status flows back: in_progress → written → published, or review/failed. No GitHub token lives in Apps Script.

## AP Brain (live)
`docs/founder-os/FoBrain.gs`. Top-bar button "Ask AP Brain" (manager+).
- **Providers (all free, each optional, keys only in Script Properties):** Groq `GROQ_API_KEY` → Cerebras `CEREBRAS_API_KEY` → OpenRouter
  `OPENROUTER_API_KEY` (":free" models only) → Mistral `MISTRAL_API_KEY` → Gemini `GEMINI_API_KEY`. Inside each provider the models are tried in
  turn: a retired model (404) is replaced by the provider's current list and remembered (`<NAME>_MODEL_AUTO`); a used-up daily allowance (429)
  moves to the next model for this answer only. 35 s budget per answer.
- **Questions:** business summary (ledger, next 14 nights with price, chance to sell, market median and sell-outs, weeks 3–8, competitors, search
  demand and top/rising searches, Wikipedia, news, forecast accuracy). Never guest names, phones, emails or booking IDs; questions are scrubbed.
- **Web research:** a planner picks up to 2 searches; Groq gpt-oss with its `browser_search` tool runs them (small model first: each search costs
  ~40k tokens of the 200k/day free allowance), then Gemini Google Search grounding (free allowance often used up), then GDELT news. Sources are
  numbered and shown under the answer. Switch: "Search Google…" in the panel.
- **Actions (`f.brain.act`):** paste a booking voucher or type "paid Mahesh ₹12,000 salary today" / "electricity bill ₹2,450 AP Suite": the model
  extracts fields, the server validates them and asks for anything missing, the panel shows a confirmation card, and "Confirm & save" calls the
  normal route (`f.booking.save`, `f.expense.save`, `f.hr.pay.save`, `f.hr.emp.save`, `f.crm.lead.save`) with all their checks. Guest details go only
  to Groq, Cerebras or Mistral (never the Gemini free tier or OpenRouter); Aadhaar-style 12-digit numbers are masked; the log keeps only the action type.
- **Changes to existing records:** "Damodar Dholkar completed all pending payments", "Priya cancelled", "move Ravi to 12 Nov", "remind me to call the plumber Friday", "plumber task done", "Asha enquiry is won". Guests, tasks and enquiries are matched inside Apps Script, so the guest list never goes to a model. The owner sees the exact amounts and taps Confirm; `f.payment.settle` rechecks each balance, so a second tap saves nothing.
- **Read:** "Who has pending payments?", "what does Damodar owe?", "who checks in tomorrow?", "open tasks", "price for AP Suite on Saturday". Answered from the sheets in Apps Script and shown only in the portal; lookup results are kept out of what later questions send to a model.
- **Prices and bulk edit:** "raise all villas 10% this weekend", "AP Suite and Villa Aranya ₹4,500 on Saturday", several orders in one message (one card each). The card shows the bulk-edit preview (nights, channel updates, floor/ceiling warnings). Saving updates the portal calendar and queues channel jobs; OTAs change when the agent or Phone assist runs them.
- **Decisions:** when an answer recommends a price, availability or follow-up change, the model adds an ACTIONS line that becomes a confirm card (channel changes and tasks only).
- **Language and figures:** replies are English unless the question is in Devanagari (set in code). Every ₹ figure is checked against the data; a mismatch gets one correction round and anything left is shown as "Check before using".
- Editor checks: `foBrainTest` (each provider), `foBrainTestResearch`. Daily AI brief email (Settings `brain_daily`). Log: BrainLog tab.

## People & HR and CRM
`docs/founder-os/FoPeople.gs`, portal `founder/people.js` (menu: People & guests).
- **People & HR:** employees of any role (caretaker, sweeper, intern on-site or remote, manager, cook, driver, security, other), salary terms
  (monthly / weekly / daily / stipend / per task, pay day), pay status this month (paid / due / part paid), salary payments (each one also books an
  expense "Staff & caretakers" for the person's villa; deleting the payment removes it), reviews and feedback with ratings, messages to staff.
  Delete is founder-only and keeps a copy in DeletedRecords; payments and reviews stay.
- **CRM:** one log of every email (sent from the owner's Google account, ~100/day, logged automatically) and WhatsApp message (opened on the phone
  with wa.me and logged when opened; nothing is sent automatically), calls and notes; guest profiles from bookings with segments (arriving soon,
  repeat, recent, lapsed, no email) and history; follow-up tasks; templates with {name}, {checkin}, {villa} (6 starter templates).
- **Leads (live enquiries):** stages new → contacted → quoted → negotiating → converted, plus cold (parked, still reminded weekly) and lost (with why:
  price, dates, other hotel…). Status Open / Converted / Cold / Lost, hot-warm-cold heat. "Calls to make" list with Call / WhatsApp / Log call.
  Each lead keeps its call and negotiation history (`f.crm.lead.touch`: outcome, what was said, our price, guest's ask) in CrmMessages; the next
  call date comes from `FoMetrics.leadNext` (outcome + any day in the note: "kal", "parso", "Friday", "20 Dec", "next week"; never after the night
  before check-in; 3 unanswered calls → cold). The lead shows every villa night by night (free / booked / closed, from bookings, blocks and the
  Channel Manager calendar) and all bookings on those nights; "Make the booking" opens a prefilled booking.
  Reminders (`foCrmRemind_`, hourly): 09:00 IST email with today's calls (hot first, last call, price talk, what is free), 18:00 IST the ones
  still not called; enquiries whose stay dates have passed close as lost. Off: Settings `crm_reminders` = off.
- Sheets: Employees, SalaryPayments, EmployeeReviews, CrmMessages, CrmLeads, CrmTasks, CrmTemplates.

## AP Channel Manager (FoChannels.gs + founder/channels.js; milestone 1 of 6)
Founder OS is the brain, the channel agent (private repo `ap-channel-agent`, a real signed-in Chromium on an always-on free machine) is the hands. Portal → **Channel Manager**.
- **Listings**: paste Airbnb / Booking.com / MakeMyTrip / Goibibo links (many at once). Own links need the villa; competitor links feed the market engines through `agent.observations` → MarketRates (with `listing_id`).
- **Rate desk**: 30 nights per villa: what you keep (the Live Pricing Desk's fill price), chance to sell, and per channel the live extranet price vs the recommended one (net ÷ (1 − commission) × (1 + channel markup), nearest ₹50, always inside the floor/ceiling). "Propose prices from the desk" or tick nights → "Set price" (net or guest price, any channels).
- **Availability**: open, close, minimum stay, stop-sell per channel. Any booking (any channel, direct, e-check-in) or owner block closes the villa's other channels at once (no approval, handed to the agent first). Removing it proposes re-opening.
- **Jobs**: proposed → approved → queued → running → verifying → done | failed → one automatic retry after 10 min → needs_human. Done only when the agent reads the new value back; a mismatch is a failure. A login, OTP, CAPTCHA, "unusual activity" or unknown screen pauses that channel and emails you; nothing retries around it.
- **Staying signed in (agent v0.3):** the agent keeps each extranet's sign-in through restarts (Chrome's "Continue where you left off" on its profiles), opens each extranet home every 20 minutes when nothing else ran there (keep-alive), and checks a sign-in screen once more from the extranet home before pausing anything. A sign-in lapse sends **one** email; when the session is back the channel resumes and the changes that met the sign-in screen go out again by themselves. Today → Channels shows, per channel, how long it has been signed in, how long a sign-in usually lasts on this machine, when the next one is likely and why the last one ended (browser restart, machine asleep, or the site ended it). Optional automatic sign-in (user name + password from the agent machine's own keychain, off by default, set up on that machine only: `npm run signin-setup -- <channel>` in ap-channel-agent); codes (OTP), CAPTCHAs and security checks always stay with you.
- **Automatic updates** (Channel Manager → Today): two owner buttons. *Automatic price changes* sets every channel to Auto-band or back to Propose. *Automatic room updates* decides whether a booking changes rooms and closes nights by itself; while it is off the nightly check only reports what differs. A change you make or approve always goes out, and the agent is never handed a job whose automation is off.
- **Modes** per channel: Observe, Propose (you approve), Auto-band (inside the band, ≤ 10 % from the last price, once a day per night, never within a day of a booking). Every channel starts in Propose with 3 days of dry-run (form filled and photographed, not saved).
- **Reservations**: the agent sends only reservation id, villa, dates, amount, currency, channel and status (the server drops anything else). Each becomes a ledger booking (origin `channel_agent`, no guest fields).
- **Parity**: direct must stay cheapest; channels more than 15 % apart are flagged.
- **Safety net**: Settings → Calendar feeds gives one secret iCal link per villa (busy dates only) to import in Airbnb and Booking.com, so booked nights stay closed even when the agent is offline. Served by `doGet ?ical=` in Code.gs.
- **Agent key**: Settings → Create the agent key (shown once, stored as a digest, scope `agent`: pull jobs, report reads, never guests or bookings). Put it in the agent machine's `.env`, never in a repo or GitHub secret.
- AP Brain understands "set AP Suite ₹4,500 on all channels this weekend" / "close Villa Aranya on Airbnb 5–7 Nov" and shows a confirm card.
- **Calendar** (Channel Manager → Calendar): month view (tap a start and an end date) and a 30-day grid per villa: status, units left, what you keep (• = your own price), each channel's price and open/closed, min/max stay, closed to arrival/departure, stop-sell. **Bulk edit**: many villas × dates × weekdays × channels: price (what you keep / channel price / % of recommended / back to recommended), units, open/close, stop-sell, min stay, max stay (0 = none), CTA, CTD, note; Preview before Apply. Nightly settings are stored in `InventoryCalendar`; your own price overrides the desk recommendation (still inside the floor/ceiling). **Day details**: every channel and the change history for one night.
- **Inventory**: Settings → units to sell per villa (a whole villa = 1). Multi-unit villas send "units left" to every channel as bookings arrive instead of closing; 0 units on a night closes it everywhere.
- **Rate plans**: derived plans (e.g. Non-refundable −10%, With breakfast +₹600) follow every Standard price change, per villa/channel, inside the band; the agent gets the extranet rate-plan id.
- **Performance**: per channel bookings, nights, revenue, commission, what you keep, kept ADR, share, cancellations, booking lead time, length of stay (last 30/90/365 days or next 90 on the books).
- **Phone assist (backup, no agent machine needed)**: while no agent is online, Today lists every approved change as a phone task (Open the extranet page → change it → Done; read_back "owner confirmed"). A booking saved anywhere closes the other channels at once and the closures are emailed immediately (each once); other waiting changes are emailed daily at 08:00. Agent machine (Oracle Always Free + Tailscale) can be set up later from Settings.
- Kill switch: Today → pause every channel (or one). Hourly: `foCmHourly_` (availability sync each hour, desk proposals once a day after 07:00). Evidence screenshots: Drive "AP Villas Founder OS Reports/Channel evidence" (30 days).

## GA4 reporting
Server-side only (Apps Script advanced service **Google Analytics Data API**, identifier `AnalyticsData`), property in Settings
(default 558430227), counting only the live hostname. Until the service is enabled and the read-only Analytics permission approved,
the portal says "not connected" and shows the steps. The site has no online checkout, so there are no purchase events; website
bookings are reconciled from the ledger (Direct · Website, or found via Website/Google).

## Phases
All 10 phases are built. GA4 reporting needs the Analytics Data API service enabled once (see above); everything else runs on the ledger.

## Investments (Founder OS Markets, free build)

Founder-only module (`#/investments`), built from the "Founder OS Markets — Product Specification" with the owner's choices of 29 Oct 2026: free data and hosting, real holdings plus paper trading, founder-only.

- **Engine:** private repo `apvillasandresorts/ap-markets` (Python, GitHub Actions). Every trading evening at 16:45 IST it ingests NSE archives (prices, delivery %, index closes with P/E), IBJA gold/silver, AMFI NAVs and FRED macro data. It then scores the Nifty 200 (technical + calibrated ML + flow), learns from matured predictions, fills paper orders at the next open with Indian charges, and sends one snapshot here. IBJA rates also run at 12:30 and 17:30.
- **Back end:** `FoInvest.gs` (paste into the Apps Script project). Tabs InvHoldings, InvTxns, InvAccounts, InvOrders, InvFills, InvWatch, InvIpos, InvDaily, InvSettings. Snapshots are kept 30 days in Drive "AP Villas Founder OS Reports/Markets". Nothing is in the shared `f.data` bundle.
- **Engine sign-in: GitHub OIDC, nothing to set up.** The workflow has `id-token: write`; each call carries a fresh GitHub-signed token (audience `ap-founder-os-markets`). `foGhOidc_` checks the RS256 signature against GitHub's JWKS (BigInt maths, keys cached 6 h), the issuer, audience, repo `apvillasandresorts/ap-markets`, branch `main` and expiry. Fallback: a markets key (portal → Investments → Settings → Fallback) as the GitHub secret `FO_MARKETS_KEY`. Either way the engine can only call `f.mk.pull`, `f.mk.report`, `f.mk.snapshot` and `f.mk.bullion`. A pull returns paper orders and the list of symbols and fund codes to price, never your real quantities or values. Wrong keys or tokens have their own lockout counter (`foKeyFail_('markets')`).
- **Valuation lab** (tab): DCF (FCFF, 5 years + optional 5-year fade to terminal, terminal reinvestment = g / ROIC), WACC by CAPM from the India 10Y (CCIL daily, OECD monthly via FRED as fallback) and each stock's beta vs Nifty 500 (1 year weekly), reverse DCF, WACC × growth grid, bear/base/bull, banks by residual income (justified P/B), peer multiples; saved valuations (InvSettings `valuations`, routes `f.inv.valuation.save/delete`) re-check margin of safety daily. Company financials are typed in (no free licensed feed).
- **Factor portfolios** (Investing options): momentum 12-1, low volatility, blend; 25 stocks, monthly rebalance, 0.30% a side, survivorship caveat shown.
- **Ask Claude:** ap-markets `mcp_server.py` (read-only MCP; `.mcp.json` in that repo) reads `data/latest.json`, market-wide results only.
- **Updates by itself:** prices / NAVs / IBJA / interest every trading evening; monthly plans (holding → SIP amount + day) post a transaction on the due date at that evening's NAV or close (`foInvAutoSip_`, adds an opening transaction first so XIRR stays right, catches up 3 months); IPO board from SEBI RHP / prospectus filings and NSE listings with listing-day prices (`foInvAutoIpo_`, only moves status forward, only fills empty fields); headlines naming your companies (ET, Mint, BusinessLine RSS); broker holdings CSV import in My portfolio (Zerodha, Kite, Groww by ISIN, others).
- **Portal:** `founder/invest.js` (screens), `founder/invest-calc.js` (real-holdings valuation, XIRR, deposits, risk profile, goal Monte Carlo, IPO verdicts) and `founder/invest-academy.js` (concept cards and quiz).
- **Alerts** (email, once each): data-quality block, red model health, drift, a new champion model, a paper account more than 15% below its peak, and gold or silver moving more than 2% in a day.
- **Money flows** (dashboard card, `snapshot.flows`): FPI net investment by route (NSDL FPI Monitor), FII / DII / pro / client index-futures positioning (NSE participant OI), Nifty and Bank Nifty put/call ratio, max pain and out-of-the-money OI walls (NSE F&O bhavcopy), bulk and block deals (yours first; also on the stock's page), G-sec curve 91D–30Y (CCIL tenor-wise yields; `gsec10y` is now the valuation lab's risk-free rate, the monthly FRED series is the fallback). Context only: none of it feeds the model until it has a track record.
- **Live IPO subscription:** the engine reads the free ipos.markets API (NSE / BSE category-wise numbers) into `ipo_feed.subscription`; `foInvAutoIpo_` adds open issues and overwrites `sub_*` (official numbers) with one `sub_history` point a day.
- **Not on the free plan (sources tried, see ap-markets `config/sources.json`):** company results as a feed (NSE's nsearchives XBRL host drops bot requests, Screener's terms forbid copying, SEC EDGAR covers almost no Indian companies); DII cash flows (NSE website API only); MCX and intraday (MCX refuses bots; needs a broker API); IPO GMP (unofficial, sites do not allow automated use).
- **Never:** live orders, signals shown to others (SEBI RA rules), or keys in Sheets or pages.


## Admin login door page · `admin/` (Dec 2026)
Every footer has one link, "Admin login" → **www.apvillasandresorts.in/admin/**: an animated page (site colours, Newsreader + Hanken Grotesk, respects
"reduce motion") with four doors: Founder OS (`/founder/`), Staff manager (`/staff/?as=manager`, same sign-in as the staff app with the manager heading),
Staff login for caretakers (`/staff/`) and AP Apeiron (`https://ap-apeiron.pages.dev/`, new tab). It signs nothing in itself; each portal checks its own
sign-in on the server. noindex, Disallow in robots.txt, strict CSP in vercel.json. New journal posts get the same footer from `scripts/post-template.html`.

## Staff manager · `staff/manager.js` + `docs/founder-os/FoStaffManager.gs` (Dec 2026)
A staff login with **Role: Staff manager** (People & HR → Staff app & housekeeping → Logins & settings → Edit, or from a team member's profile). Same
mobile + PIN sign-in at /staff/; the manager also gets two tabs, Hindi first:
- **जाँच / Check:** today's cleaning score for the villas their login may see (ring + guest-ready / waiting / to fix / photos missing), cleaning waiting for
  approval (approve, or ask for a correction with a reason and the areas to photograph again: the caretaker is emailed, as when the founder decides), every
  photo of the day with the AI's view (approve / redo with a reason), guest preparation progress, open problems (mark fixed), "check the rest with AI".
  A manager cannot approve their own cleaning. Every decision carries `staff:<mobile> <name>` and is in the Audit tab; the founder is emailed (Staff alerts).
- **कैमरे / Cameras:** only cameras the founder ticked "Staff manager can see", in the manager's villas (no villa = common area), plus 3 days of camera events.
- When a caretaker sends a villa for approval, every active manager who may see that villa is emailed (their language) with a link to /staff/#clean.
- Demo: `/staff/?demo=1&as=manager`. Server routes `f.st.mgr.*` / `f.st.cam.*` exist only for a manager session; a caretaker gets "Unknown action".
- Changing a login's role signs that phone out, so the next sign-in shows the right screens.

## Cameras (EZVIZ) · `founder/cameras.js` + `assets/js/cam-player.js` + `docs/founder-os/FoCameras.gs` (Dec 2026)
Founder OS → **Cameras** (founder and Founder OS managers): Live view, Events & AI, Names, AI & alerts (founder only).
- **Setup (owner, once):** sign in at https://open.ezvizlife.com with the same EZVIZ account as the cameras → developer console → create an application →
  copy AppKey and AppSecret → Apps Script → Project Settings → Script properties: `EZVIZ_APP_KEY`, `EZVIZ_APP_SECRET` (typed there only; never in chat or in
  this public repo). In the EZVIZ app, per camera: **Video encryption off** (the web player cannot show encrypted video) and **Motion detection** (+ Human
  detection where the model has it) on. Then Founder OS → Cameras → Names, AI & alerts → Test connection. Optional: `EZVIZ_API` (another EZVIZ address),
  `EZVIZ_CODE_<SERIAL>` (a camera's verification code, sent with live requests for models that accept it).
- **How it works:** the server keeps an EZVIZ access token (about 7 days, renewed by itself, Script Property `FO_EZ_TOKEN`), reads the camera list, and gives a
  signed-in viewer a 10-minute HLS address for one camera (`/api/lapp/live/address/get`, protocol 2). The browser plays it (Safari natively, others with
  `assets/vendor/hls/hls.light.min.js`, hls.js 1.7.5, Apache-2.0). Stills via `/api/lapp/device/capture` are passed through as data, never as EZVIZ links.
  Nothing is recorded or stored; every live view and still is in the Audit tab. CSP: `media-src` / `connect-src` allow only `*.ezvizlife.com`, `*.ezviz.com`,
  `*.ys7.com` on /founder/ and /staff/.
- **Watching (hourly, `foCamHourly_` from foHourly):** offline / back online (email when a camera goes offline); motion / person events the cameras detect
  themselves (`/api/lapp/alarm/list`) into tab **CameraLog**, email for night events on cameras marked "Night alerts"; **AI look** at the hours you pick
  (default 7, 13, 19, 22 IST): a still from each camera marked "AI look" (6 per run at most) checked by the free Gemini / Groq key (`GEMINI_API_KEY` /
  `GROQ_API_KEY`, same as the cleaning photos) for gate open, water, smoke, mess, lights on in daylight, someone climbing, view blocked; it counts people
  and never identifies anyone; a high concern is emailed at once; **morning property update** email (cameras online, movement, AI notes, yesterday's
  cleaning score). Settings key `cam_watch` (Names, AI & alerts → Watching & notifications).
- **Limits:** EZVIZ's free developer quota limits how many API calls a day an app may make; continuous AI on live video, face recognition and cloud recording
  are not built (recording is EZVIZ CloudPlay, a paid EZVIZ plan, only if the owner chooses it). Keep cameras out of guest rooms and bathrooms.
- **Go live:** paste `FoStaffManager.gs` and `FoCameras.gs` as new files (after FoStaff), update `FoCore.gs` (StaffLogins `role` column, CameraLog tab, the
  camera route and hourly hooks) and `FoStaff.gs` (role, manager routes hook, manager email), then deploy a new version on the same deployment.
