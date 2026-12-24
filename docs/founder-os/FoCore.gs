/**
 * AP Villas Founder OS · backend part 1: configuration, data store, security (passphrase + email OTP, trusted device for 24 h), sessions, audit, API router.
 * Lives as extra files in the same Apps Script project as the e-check-in (it reuses that project's permissions,
 * web app URL and the Sheet). Website front end: /founder/ (www.apvillasandresorts.in/founder/).
 * Every function and constant here starts with "fo" / "FO" so nothing clashes with Code.gs or BlogMailer.gs.
 * Setup + operations guide: docs/founder-os/README.md (this folder is not deployed to the website).
 *
 * Secrets never live in this file (the repo is public). Script Properties hold them:
 *   FO_FOUNDER_EMAIL  the founder's login email (set once in Project Settings → Script properties)
 *   FO_PEPPER         random key for OTP / passphrase / session digests (created by foSetup)
 *   FO_DATA_ID        the private "AP Villas Founder OS — Data" spreadsheet (created by foSetup)
 */
const FO = {
  DATA_NAME: 'AP Villas Founder OS — Data',
  TZ: 'Asia/Kolkata',
  OTP_TTL_S: 300,            // code valid for 5 minutes
  OTP_MAX_TRIES: 5,          // wrong codes before the challenge is destroyed
  OTP_RESEND_GAP_S: 60,      // resend cooldown
  OTP_SENDS_PER_HOUR: 6,     // emails per hour, all challenges together
  PASS_FAILS_PER_HOUR: 8,    // wrong passphrases per hour before sign-in pauses (and the founder is told)
  PASS_MIN: 12,
  RESETS_PER_HOUR: 3,        // "Forgot passphrase" requests per hour, all emails together
  CALLBACKS_PER_HOUR: 30,    // website "Call me back" requests per hour, all numbers together
  PASS_ROUNDS: 1500,         // PBKDF2-HMAC-SHA256 iterations (plus a server-side pepper)
  SESSION_IDLE_MIN: 1440,    // a signed-in device stays signed in for up to a day (owner, 19 Dec 2026), even when idle
  SESSION_MAX_H: 24,         // and always ends after 24 hours
  DEVICE_TRUST_H: 24,        // after an email code, the same browser signs in with the passphrase alone for 24 hours
  SESSION_ROTATE_MIN: 15,    // a fresh token is issued every 15 minutes of use
  ROLES: { founder: 3, manager: 2, viewer: 1 },
};

// Tab name → columns. Every tab is plain text (dates as YYYY-MM-DD, times as ISO strings) so Sheets never reformats values.
const FO_TABS = {
  Users: ['email', 'name', 'role', 'status', 'pass_salt', 'pass_hash', 'pass_set_at', 'created_at'],
  Audit: ['ts', 'actor', 'action', 'detail', 'result'],
  Properties: ['property_id', 'name', 'unit_type', 'units', 'bedrooms', 'sleeps', 'from_rate', 'active', 'notes'],
  Channels: ['channel', 'kind', 'commission_pct', 'payment_fee_pct', 'notes'],
  Guests: ['guest_id', 'name', 'phone', 'email', 'city', 'state', 'first_seen', 'notes'],
  Bookings: ['booking_id', 'external_id', 'channel', 'source_account', 'property_id', 'guest_id', 'guest_name',
    'created_at', 'created_basis', 'checkin', 'checkout', 'nights', 'adults', 'children', 'status',
    'gross_amount', 'discount', 'taxes', 'commission', 'commission_basis', 'retained_amount',
    'acquisition_source', 'payment_channel', 'comms_channel', 'origin', 'origin_ref', 'source_hash',
    'synced_at', 'updated_at', 'updated_by', 'version', 'notes', 'unit', 'source_code'],   // unit: suite allotted inside a multi-suite villa (Rudrangan), added 21 Dec 2026 as the last column
  Payments: ['payment_id', 'booking_id', 'date', 'type', 'amount', 'method', 'reference', 'origin', 'origin_ref', 'created_at', 'created_by'],
  History: ['ts', 'booking_id', 'actor', 'action', 'detail'],
  Exceptions: ['exception_id', 'type', 'severity', 'booking_id', 'origin_ref', 'detail', 'data', 'status', 'created_at', 'resolved_at', 'resolved_by', 'resolution'],
  Imports: ['import_id', 'ts', 'source', 'file', 'rows', 'created', 'matched', 'unchanged', 'exceptions', 'failed', 'actor', 'status', 'note'],
  Blocks: ['block_id', 'property_id', 'start', 'end', 'reason', 'created_at', 'created_by'],
  Expenses: ['expense_id', 'date', 'property_id', 'category', 'amount', 'vendor', 'basis', 'note', 'created_at', 'updated_at', 'updated_by'],
  // phases 5–10 (FoInsights.gs)
  Budgets: ['budget_id', 'month', 'property_id', 'category', 'amount', 'note', 'created_at', 'updated_at', 'updated_by'],
  Charts: ['chart_id', 'title', 'metric', 'chart_type', 'date_dimension', 'grain', 'range', 'filters', 'comparison', 'dataset', 'refresh_policy', 'pinned', 'created_at', 'updated_at', 'updated_by', 'last_refresh', 'refresh_status'],
  Dashboards: ['dashboard_id', 'name', 'charts', 'filters', 'created_at', 'updated_at', 'updated_by'],
  Reports: ['report_id', 'type', 'period_key', 'from', 'to', 'generated_at', 'data_freshness', 'status', 'html_id', 'pdf_id', 'emailed', 'actor'],
  Snapshots: ['date', 'created_at', 'metrics'],
  Events: ['event_id', 'name', 'start', 'end', 'kind', 'confidence', 'source', 'created_at', 'updated_at', 'updated_by'],
  Decisions: ['decision_id', 'rec_key', 'title', 'status', 'note', 'follow_up_metric', 'baseline', 'review_date', 'outcome', 'decided_at', 'decided_by', 'created_at', 'updated_at', 'updated_by'],
  Settings: ['key', 'value', 'updated_at'],
  // market intelligence + pricing (FoMarket.gs)
  Competitors: ['competitor_id', 'name', 'type', 'area', 'distance_km', 'bedrooms', 'sleeps', 'segment', 'website', 'listing_urls', 'positioning', 'amenities', 'review_themes', 'notes', 'last_checked', 'source_url', 'created_at', 'updated_at', 'updated_by'],
  MarketRates: ['obs_id', 'competitor', 'observed_at', 'stay_date', 'nights', 'unit_type', 'bedrooms', 'sleeps', 'price_total', 'price_per_night', 'taxes_included', 'source_type', 'source_url', 'confidence', 'notes', 'collected_by', 'created_at', 'availability', 'group_size', 'target_property', 'platform', 'listing_id'],
  DemandSignals: ['signal_id', 'date', 'source', 'metric', 'keyword', 'value', 'period', 'growth_pct', 'source_url', 'notes', 'collected_by', 'created_at'],
  // SEO & marketing (FoSearch.gs)
  SeoKeywords: ['keyword_id', 'keyword', 'target_page', 'notes', 'status', 'created_at', 'updated_at', 'updated_by'],
  SeoRanks: ['date', 'keyword', 'clicks', 'impressions', 'ctr', 'position', 'period', 'created_at'],
  SeoTopics: ['topic_id', 'title', 'keyword', 'intent', 'priority', 'notes', 'status', 'source', 'requested_by', 'slug', 'started_at', 'created_at', 'updated_at', 'updated_by', 'score', 'why', 'target_date', 'auto'],
  // Live Pricing Desk (FoSignals.gs + FoDesk.gs)
  Signals: ['signal_row', 'signal_id', 'property', 'for_date', 'raw_value', 'index', 'source_url', 'fetched_at', 'status', 'run_id', 'notes', 'imported_by'],
  CompSet: ['property', 'key', 'name', 'competitor_id', 'platforms', 'score', 'hotel', 'why', 'in_set', 'since', 'challenger_weeks', 'pinned', 'updated_at'],
  CompChanges: ['change_id', 'date', 'property', 'action', 'key', 'name', 'score', 'reason'],
  Recommendations: ['rec_id', 'computed_at', 'property', 'for_date', 'price', 'low', 'high', 'confidence', 'channels', 'factors', 'inputs', 'run_id'],
  PriceDecisions: ['decision_id', 'decided_at', 'decided_by', 'property', 'for_date', 'channel', 'recommended', 'set_price', 'accepted', 'reason', 'slot'],
  BotRuns: ['run_id', 'at', 'bot', 'platform', 'mode', 'pages', 'prices', 'sold_out', 'discovered', 'blocked', 'status', 'note', 'start', 'end', 'result', 'error_code'],
  DeletedRecords: ['deleted_id', 'deleted_at', 'deleted_by', 'kind', 'record_id', 'origin', 'origin_ref', 'channel', 'external_id', 'summary', 'reason', 'data_json'],
  SearchKeywords: ['date', 'fetched_at', 'keyword', 'kinds', 'seeds', 'top_24h', 'top_7d', 'rising', 'latest', 'latest_date', 'avg7', 'avg30', 'change', 'series', 'anchor'],
  SearchExtra: ['date', 'kind', 'key', 'data'],
  Employees: ['emp_id', 'name', 'role', 'role_title', 'work_mode', 'property_ids', 'phone', 'email', 'joined', 'salary_amount', 'salary_cycle', 'pay_day', 'status', 'notes', 'created_at', 'updated_at', 'updated_by'],
  SalaryPayments: ['pay_id', 'emp_id', 'emp_name', 'period', 'amount', 'paid_on', 'mode', 'ref', 'kind', 'note', 'expense_id', 'created_at', 'updated_at', 'updated_by'],
  // Investments (FoInvest.gs): founder-only, never in the shared data bundle
  InvHoldings: ['holding_id', 'kind', 'name', 'symbol', 'fund_code', 'units', 'avg_cost', 'invested', 'start_date', 'rate_pct', 'compounding', 'maturity_date', 'monthly_amount', 'current_value', 'value_date', 'purity', 'account', 'goal', 'notes', 'status', 'created_at', 'updated_at', 'updated_by', 'sip_amount', 'sip_day', 'sip_last'],
  InvTxns: ['txn_id', 'holding_id', 'date', 'type', 'units', 'price', 'amount', 'note', 'created_at', 'created_by'],
  InvAccounts: ['account_id', 'name', 'strategy', 'starting_cash', 'benchmark', 'risk_json', 'created_at', 'status', 'notes', 'rules_id'],
  InvOrders: ['order_id', 'account_id', 'symbol', 'side', 'type', 'qty', 'limit_price', 'trigger_price', 'trigger_dir', 'target', 'stop', 'amount', 'sip_day', 'validity', 'status', 'filled_qty', 'note', 'origin', 'parent', 'oco_with', 'last_sip', 'placed_at', 'updated_at', 'placed_by'],
  InvFills: ['fill_id', 'order_id', 'account_id', 'symbol', 'side', 'qty', 'price', 'date', 'charges', 'charges_json', 'slippage_bps', 'origin', 'created_at'],
  InvWatch: ['symbol', 'kind', 'note', 'added_at'],
  InvIpos: ['ipo_id', 'name', 'type', 'status', 'open', 'close', 'allotment', 'listing', 'price_low', 'price_high', 'lot', 'issue_size_cr', 'fresh_cr', 'ofs_cr', 'sub_qib', 'sub_bnii', 'sub_snii', 'sub_nii', 'sub_retail', 'sub_emp', 'sub_total', 'sub_history', 'gmp_json', 'pe_post', 'peer_pe', 'rev_cagr', 'pat_cagr', 'roe', 'roce', 'de', 'anchor_cr', 'anchor_names', 'lead_managers', 'red_flags', 'listing_open', 'listing_close', 'notes', 'updated_at', 'updated_by', 'source_url', 'auto'],
  InvDaily: ['date', 'light', 'regime', 'top5', 'gold', 'silver', 'paper_equity', 'open_ipos', 'created_at'],
  InvSettings: ['key', 'value', 'updated_at'],
  EmployeeReviews: ['review_id', 'emp_id', 'date', 'kind', 'rating', 'note', 'created_at', 'updated_at', 'updated_by'],
  CrmMessages: ['msg_id', 'at', 'channel', 'direction', 'contact_type', 'contact_id', 'name', 'to', 'subject', 'body', 'status', 'template', 'related', 'by', 'created_at', 'updated_at', 'updated_by'],
  CrmLeads: ['lead_id', 'name', 'phone', 'email', 'source', 'villa', 'checkin', 'nights', 'guests', 'stage', 'value_inr', 'next_followup', 'lost_reason', 'notes', 'created_at', 'updated_at', 'updated_by', 'last_contact', 'last_outcome', 'attempts', 'offered_inr', 'guest_budget_inr', 'next_reason', 'closed_at',
    'page', 'landing_page', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'source_code'],   // where a website lead came from (23 Dec 2026), separate fields
  CrmTasks: ['task_id', 'title', 'due', 'contact_type', 'contact_id', 'done', 'notes', 'created_at', 'updated_at', 'updated_by'],
  CrmTemplates: ['template_id', 'name', 'channel', 'audience', 'subject', 'body', 'created_at', 'updated_at', 'updated_by'],
  // AP Channel Manager (FoChannels.gs)
  Listings: ['listing_id', 'platform', 'platform_listing_id', 'url_clean', 'role', 'villa', 'extranet_property_id', 'extranet_room_id', 'bedrooms', 'sleeps', 'distance_band', 'comp_set', 'schedule', 'status', 'name', 'rating', 'reviews', 'added_at'],
  ChannelState: ['villa', 'channel', 'date', 'rate', 'available', 'min_stay', 'stop_sell', 'read_at', 'max_stay', 'cta', 'ctd', 'inventory', 'occ'],
  InventoryCalendar: ['villa', 'date', 'units', 'price_net', 'min_stay', 'max_stay', 'cta', 'ctd', 'stop_sell', 'closed', 'note', 'updated_at', 'updated_by', 'price_channel', 'occ', 'live_ref'],
  PriceSchedules: ['schedule_id', 'name', 'villas', 'channels', 'date_from', 'date_to', 'weekdays', 'lead_from', 'lead_to', 'time_from', 'time_to', 'price_mode', 'value', 'occ', 'status', 'created_by', 'created_at', 'updated_at', 'updated_by', 'pct_base'],
  RatePlans: ['plan_id', 'name', 'villa', 'channels', 'adjust_pct', 'adjust_amt', 'meal', 'refund', 'ext_ids', 'active', 'created_at', 'updated_at', 'updated_by'],
  ChannelJobs: ['job_id', 'idem_key', 'type', 'villa', 'channel', 'date_from', 'date_to', 'old_value', 'new_value', 'band_lo', 'band_hi', 'reason', 'mode', 'state', 'attempts', 'claimed_by', 'lease_until', 'failed_at', 'read_back', 'evidence_ref', 'error_code', 'message', 'created_by', 'created_at', 'approved_by', 'approved_at', 'done_at', 'rate_plan', 'occ'],
  ChannelSettings: ['channel', 'enabled', 'mode', 'dry_run', 'dry_until', 'paused', 'pause_reason', 'commission_pct', 'markup_pct', 'permission_note', 'enabled_by', 'enabled_at'],
  ChannelReservations: ['reservation_id', 'channel', 'villa', 'checkin', 'checkout', 'amount', 'currency', 'status', 'read_at'],
  BrainLog: ['asked_at', 'user', 'question', 'provider', 'model', 'ms', 'ok', 'error'],
  News: ['news_id', 'published_at', 'fetched_at', 'title', 'source', 'url', 'lang', 'category', 'categories', 'impact', 'direction', 'score', 'summary', 'query', 'alerted'],
  Campaigns: ['campaign_id', 'name', 'channel', 'utm_campaign', 'utm_source', 'utm_medium', 'landing_url', 'start', 'end', 'budget', 'spent', 'notes', 'status', 'created_at', 'updated_at', 'updated_by'],
  // growth & strategy (FoGrowth.gs)
  Partners: ['partner_id', 'org', 'kind', 'city', 'website', 'email', 'phone', 'poc_name', 'poc_role', 'source_url', 'verified_at', 'why', 'stage', 'next_step', 'next_date', 'notes', 'last_contact', 'origin', 'created_at', 'updated_at', 'updated_by'],
  AdStats: ['row_id', 'platform', 'date', 'campaign', 'spend', 'impressions', 'clicks', 'conversions', 'conv_value', 'source', 'imported_at'],
  KeywordVolumes: ['keyword', 'avg_monthly_searches', 'competition', 'low_bid', 'high_bid', 'source', 'imported_at'],
  PartnerContacts: ['contact_id', 'partner_id', 'name', 'role', 'email', 'phone', 'source_url', 'found_at', 'is_main', 'created_at', 'updated_at', 'updated_by'],
  PartnerLog: ['log_id', 'partner_id', 'at', 'kind', 'summary', 'outcome', 'next_step', 'next_date', 'by'],
  Jobs: ['job', 'started', 'finished', 'status', 'detail'],
  // Staff portal (FoStaff.gs): caretaker logins (PIN digests only), daily cleaning photos with the AI check, restaurant / guest-service bills
  StaffLogins: ['login_id', 'name', 'phone', 'emp_id', 'lang', 'property_ids', 'status', 'pin_salt', 'pin_hash', 'pin_set_at', 'last_login', 'created_at', 'created_by', 'updated_at', 'updated_by', 'email', 'role'],
  GuestReviews: ['review_id', 'booking_id', 'guest_id', 'guest_name', 'property_id', 'checkin', 'checkout', 'rating', 'behaviour', 'room_left', 'rules', 'damage', 'damage_note', 'keys', 'items_left', 'would_host', 'return_hint', 'note', 'by', 'created_at', 'updated_at', 'checkout_at', 'late_checkout'],
  CameraLog: ['log_id', 'ts', 'date', 'cam_id', 'cam_name', 'villa', 'kind', 'severity', 'text_en', 'text_hi', 'people', 'source', 'event_id', 'ack_by', 'ack_at', 'ack_note'],
  StaffIssues: ['issue_id', 'date', 'property_id', 'unit', 'place', 'text', 'urgent', 'status', 'file_id', 'created_at', 'created_by', 'resolved_at', 'resolved_by', 'resolution', 'severity', 'category', 'area'],
  StaffInspections: ['insp_id', 'date', 'place', 'property_id', 'unit', 'revision', 'status', 'score', 'photos', 'checklist', 'issues', 'summary', 'arrival', 'submitted_at', 'submitted_by', 'decided_at', 'decided_by', 'decision_note', 'fix_areas', 'prev_id', 'summary_hi'],
  StaffPhotos: ['photo_id', 'date', 'property_id', 'unit', 'place', 'area', 'area_source', 'clean', 'confidence', 'note_en', 'note_hi', 'provider', 'file_id', 'taken_at', 'taken_by', 'review', 'review_note', 'reviewed_by', 'reviewed_at', 'width', 'height', 'sharp', 'light', 'score', 'ai_tries', 'checks', 'damage', 'left_items', 'match', 'ref', 'hash', 'dup_of', 'age_min', 'flags', 'second', 'orig_name', 'orig_size', 'client_time'],
  StaffChecks: ['booking_id', 'item_id', 'done', 'at', 'by'],
  // Guest payments the caretaker records in the staff app (FoStaffPay.gs): UPI / online with a screenshot, cash until the founder marks it received
  StaffCollections: ['collection_id', 'group_id', 'date', 'kind', 'booking_id', 'bill_id', 'bill_no', 'property_id', 'unit', 'guest_name', 'method', 'amount', 'ref', 'payment_id', 'file_id', 'source', 'age_min', 'hash', 'dup_of', 'flags', 'orig_name', 'orig_size', 'cash_status', 'received_at', 'received_by', 'received_note', 'recorded_at', 'recorded_by', 'staff_name', 'login_id'],
  StaffReviews: ['date', 'place', 'name', 'score', 'need', 'have', 'missing', 'issues', 'photos', 'arrival', 'created_at'],
  StaffBills: ['bill_id', 'bill_no', 'client_id', 'date', 'booking_id', 'booking_ref', 'property_id', 'unit', 'place_name', 'guest_name', 'phone', 'items_json', 'categories', 'subtotal', 'discount', 'total', 'payment', 'method_ref', 'status', 'paid_at', 'paid_method', 'paid_ref', 'paid_by', 'created_at', 'created_by', 'staff_name', 'void', 'updated_by'],
  // Breakfast orders from the guest menu page (FoBreakfast.gs): one row per booking and morning
  BreakfastOrders: ['order_id', 'booking_id', 'property_id', 'unit', 'for_date', 'members', 'tea', 'coffee', 'items', 'extras_json', 'extras_total', 'guest_note', 'lang', 'status', 'ordered_at', 'updated_at', 'updated_by', 'status_at', 'status_by', 'revision'],
};

// ---------------------------------------------------------------- setup (run once from the editor) ----------------
/** Creates the private data spreadsheet, the founder user and the hourly sync. Safe to re-run. */
function foSetup() {
  const p = PropertiesService.getScriptProperties();
  const email = String(p.getProperty('FO_FOUNDER_EMAIL') || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Set the script property FO_FOUNDER_EMAIL first (Project Settings → Script properties).');
  if (!p.getProperty('FO_PEPPER')) p.setProperty('FO_PEPPER', foRandom_() + foRandom_());
  let id = p.getProperty('FO_DATA_ID');
  if (!id) { id = SpreadsheetApp.create(FO.DATA_NAME).getId(); p.setProperty('FO_DATA_ID', id); }
  Object.keys(FO_TABS).forEach(foTab_);
  const ss = foSS_(), first = ss.getSheetByName('Sheet1'); if (first && ss.getSheets().length > 1) ss.deleteSheet(first);
  if (!foRows_('Users').some(u => u.email === email)) foAppend_('Users', { email, name: 'Apoorv Singh', role: 'founder', status: 'active', created_at: foNow_() });
  foSeedReference_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'foHourly').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('foHourly').timeBased().everyHours(1).create();
  if (typeof foCmEnsureTick_ === 'function') foCmEnsureTick_();   // Channel Manager price schedules, every 15 minutes
  const r = foSyncCheckins_('setup'); foFlush_();
  foAudit_('system', 'setup', 'Founder OS ready; e-check-in sync: ' + JSON.stringify(r), 'ok');
  Logger.log('Founder OS ready. Data sheet: ' + ss.getUrl() + ' · sync: ' + JSON.stringify(r));
}
/** Hourly: pull new e-check-ins into the booking ledger and re-check reconciliation. Runs without anyone signed in. */
function foHourly() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try { foSyncCheckins_('schedule'); foFlush_(); } finally { lock.releaseLock(); }
  if (typeof foDailyIfDue_ === 'function') { foDailyIfDue_(); foFlush_(); }   // snapshot, scheduled reports, chart refresh: once a day after 07:00 IST
  if (typeof foDeskHourly_ === 'function') {   // Live Pricing Desk: recompute, alerts, 07:00 brief (failures are logged, never block the sync)
    try { const r = foDeskHourly_(); if (/brief sent/.test(r)) foAppend_('Jobs', { job: 'desk', started: foNow_(), finished: foNow_(), status: 'ok', detail: r }); }
    catch (e) { foAppend_('Jobs', { job: 'desk', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
    foFlush_();
  }
  if (typeof foCloudSyncIfDue_ === 'function') { try { foCloudSyncIfDue_(); } catch (e) {} foFlush_(); }   // nightly one-way copy to AP Apeiron
  if (typeof foCrmRemind_ === 'function') {   // leads: morning call list, evening "still to call", dates passed → closed
    try { const r = foCrmRemind_({}); if (r && r !== 'not due') foAppend_('Jobs', { job: 'crm_remind', started: foNow_(), finished: foNow_(), status: 'ok', detail: r }); }
    catch (e) { foAppend_('Jobs', { job: 'crm_remind', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
    foFlush_();
  }
  if (typeof foStaffHourly_ === 'function') {   // Staff portal: re-check photos the AI could not read, evening cleanliness review
    try { const r = foStaffHourly_(); if (r) foAppend_('Jobs', { job: 'staff_review', started: foNow_(), finished: foNow_(), status: 'ok', detail: r }); }
    catch (e) { foAppend_('Jobs', { job: 'staff_review', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
    foFlush_();
  }
  if (typeof foCamHourly_ === 'function') {   // EZVIZ cameras: offline alerts, motion events, AI look at stills, morning property update
    try { const r = foCamHourly_(); if (r) foAppend_('Jobs', { job: 'cameras', started: foNow_(), finished: foNow_(), status: 'ok', detail: r }); }
    catch (e) { foAppend_('Jobs', { job: 'cameras', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
    foFlush_();
  }
  if (typeof foCmHourly_ === 'function') {   // AP Channel Manager: bookings anywhere close the other channels; daily rate proposals
    try { foCmHourly_(); } catch (e) { foAppend_('Jobs', { job: 'channels', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
    foFlush_();
  }
}

function foSeedReference_() {
  if (!foRows_('Properties').length) {
    // from content/business-facts.json (whole-villa rentals: 1 rentable unit each, so the inventory unit is the villa-night)
    [['divinestay', 'Divinestay', 3, 8, 5500], ['ap-suite', 'AP Suite', 2, 4, 4200], ['om-shanti-stay', 'Om Shanti Stay', 2, 6, 4500],
      ['villa-aranya', 'Villa Aranya', 3, 8, 5800], ['rudrangan-suites', 'Rudrangan Suites', 3, 6, 5200]]
      .forEach(([property_id, name, bedrooms, sleeps, from_rate]) => foAppend_('Properties', { property_id, name, unit_type: 'villa', units: 1, bedrooms, sleeps, from_rate, active: 'yes' }));
  }
  if (!foRows_('Channels').length) {
    // commission_pct left blank = unknown (never guessed). The founder fills real rates in Settings.
    [['Direct', 'direct'], ['Direct · WhatsApp', 'direct'], ['Direct · Phone', 'direct'], ['Direct · Website', 'direct'], ['Walk-in', 'direct'],
      ['Booking.com', 'ota'], ['Airbnb', 'ota'], ['MakeMyTrip', 'ota'], ['Goibibo', 'ota'], ['Agoda', 'ota'], ['Other', 'other'], ['Unknown', 'other']]
      .forEach(([channel, kind]) => foAppend_('Channels', { channel, kind }));
  }
}

// ---------------------------------------------------------------- data store helpers ----------------
// Speed: everything a request touches is opened once and read once per execution (Sheets calls cost ~100-300 ms each).
// Rows are handed out as copies, so callers can never corrupt the in-memory copy; every write updates/invalidates it.
var FO_MEMO = { ss: null, tabs: {}, rows: {}, last: {}, dirty: false };
function foSS_() {
  if (FO_MEMO.ss) return FO_MEMO.ss;
  const id = PropertiesService.getScriptProperties().getProperty('FO_DATA_ID');
  if (!id) throw new Error('Founder OS is not set up yet (run foSetup).');
  return (FO_MEMO.ss = SpreadsheetApp.openById(id));
}
function foTab_(name) {
  if (FO_MEMO.tabs[name]) return FO_MEMO.tabs[name];
  const ss = foSS_(), cols = FO_TABS[name];
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), Math.max(cols.length, 1)).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#E7EFEA');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < cols.length) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  }
  return (FO_MEMO.tabs[name] = sh);
}
function foLastRow_(name) { if (FO_MEMO.last[name] == null) FO_MEMO.last[name] = foTab_(name).getLastRow(); return FO_MEMO.last[name]; }
function foRows_(name) {
  if (!FO_MEMO.rows[name]) {
    const sh = foTab_(name), n = foLastRow_(name) - 1, cols = FO_TABS[name];
    FO_MEMO.rows[name] = n < 1 ? [] : sh.getRange(2, 1, n, cols.length).getValues().map((r, i) => {
      const o = { _row: i + 2 };
      cols.forEach((c, j) => { const v = r[j]; o[c] = v instanceof Date ? Utilities.formatDate(v, FO.TZ, "yyyy-MM-dd'T'HH:mm:ss") : (v == null ? '' : String(v)); });
      return o;
    });
  }
  return FO_MEMO.rows[name].map(o => Object.assign({}, o));
}
function foCell_(v) { const s = v == null ? '' : String(v).slice(0, 5000); return /^[=+@]/.test(s) || /^-[^\d]/.test(s) ? "'" + s : s; }   // no formula injection
/** Marks the founder data as changed: the cached data bundle is dropped now and again when the request ends. */
function foTouch_() { if (!FO_MEMO.dirty) { FO_MEMO.dirty = true; foBumpVersion_(); } }
function foBumpVersion_() { PropertiesService.getScriptProperties().setProperty('FO_DATA_VER', String(Date.now()) + Math.floor(Math.random() * 1000)); }
function foFlush_() { if (FO_MEMO.dirty) { foBumpVersion_(); FO_MEMO.dirty = false; } }
function foAppend_(name, obj) {
  const sh = foTab_(name), cols = FO_TABS[name], last = foLastRow_(name), vals = cols.map(c => foCell_(obj[c]));
  if (sh.getMaxRows() <= last + 1) { sh.insertRowsAfter(sh.getMaxRows(), 200); sh.getRange(last + 1, 1, 200, cols.length).setNumberFormat('@'); }
  sh.getRange(last + 1, 1, 1, cols.length).setValues([vals]);
  FO_MEMO.last[name] = last + 1;
  if (FO_MEMO.rows[name]) { const o = { _row: last + 1 }; cols.forEach((c, j) => { o[c] = String(vals[j]).replace(/^'/, ''); }); FO_MEMO.rows[name].push(o); }
  if (name !== 'Audit' && name !== 'Jobs') foTouch_();
}
function foUpdate_(name, row, obj) {
  const sh = foTab_(name), cols = FO_TABS[name], vals = cols.map(c => foCell_(obj[c]));
  sh.getRange(row, 1, 1, cols.length).setValues([vals]);
  const r = FO_MEMO.rows[name] && FO_MEMO.rows[name].find(x => x._row === row);
  if (r) cols.forEach((c, j) => { r[c] = String(vals[j]).replace(/^'/, ''); });
  foTouch_();
}
function foDeleteRow_(name, row) {
  foTab_(name).deleteRow(row);
  delete FO_MEMO.rows[name]; delete FO_MEMO.last[name];
  foTouch_();
}
function foNow_() { return Utilities.formatDate(new Date(), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }
function foToday_() { return Utilities.formatDate(new Date(), FO.TZ, 'yyyy-MM-dd'); }
function foRandom_() { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())).replace(/=+$/, ''); }
function foId_(prefix) { return prefix + '-' + Utilities.formatDate(new Date(), FO.TZ, 'yyMMdd') + '-' + foRandom_().replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase(); }
function foAudit_(actor, action, detail, result) {
  try { foAppend_('Audit', { ts: foNow_(), actor: actor || '', action, detail: String(detail || '').slice(0, 900), result: result || '' }); } catch (e) {}
}

// ---------------------------------------------------------------- cryptography ----------------
function foPepper_() { const s = PropertiesService.getScriptProperties().getProperty('FO_PEPPER'); if (!s) throw new Error('Founder OS is not set up yet.'); return s; }
function foBytesHex_(b) { return b.map(x => ('0' + (x & 255).toString(16)).slice(-2)).join(''); }
function foHmac_(msg) { return foBytesHex_(Utilities.computeHmacSha256Signature(String(msg), foPepper_())); }
function foSafeEqual_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
/** PBKDF2-HMAC-SHA256 (one 32-byte block). Key = pepper + passphrase, so a leaked sheet alone cannot be brute-forced. */
function foPbkdf2_(pass, salt, rounds) {
  const key = Utilities.newBlob(foPepper_() + '|' + pass).getBytes();
  const hmac = (m) => Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, m, key);
  let u = hmac(Utilities.newBlob(salt).getBytes().concat([0, 0, 0, 1])), t = u.slice();
  for (let i = 1; i < rounds; i++) { u = hmac(u); for (let j = 0; j < t.length; j++) t[j] ^= u[j]; }
  return foBytesHex_(t);
}
/** Six digits from a secure random source (java SecureRandom behind getUuid), with rejection sampling so every code is equally likely. */
function foOtp_() {
  for (;;) {
    const h = foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()));
    const n = parseInt(h.slice(0, 8), 16);
    if (n < 4294000000) return ('00000' + (n % 1000000)).slice(-6);
  }
}

// ---------------------------------------------------------------- sign-in: factor 1 (passphrase) + factor 2 (email OTP) ----------------
function foUser_(email) { return foRows_('Users').find(u => u.email === String(email || '').trim().toLowerCase() && u.status === 'active'); }
/** Name/role/status only (no passphrase hash), cached per data version so ordinary requests skip the Users sheet read. */
function foUserLite_(email) {
  const c = CacheService.getScriptCache(), key = 'FO_U_' + (PropertiesService.getScriptProperties().getProperty('FO_DATA_VER') || '0') + '_' + foHmac_(email).slice(0, 16);
  const hit = c.get(key); if (hit) return hit === '-' ? null : JSON.parse(hit);
  const u = foUser_(email), lite = u ? { email: u.email, name: u.name, role: u.role, status: u.status } : null;
  c.put(key, lite ? JSON.stringify(lite) : '-', 120);   // direct edits in the Users sheet take effect within 2 minutes
  return lite;
}
function foMask_(email) { const [a, d] = String(email).split('@'); return a.slice(0, 2) + '•••@' + d; }
/** Fixed-window counter: the window starts at the first event and is not extended by later ones (stored as "count|windowEndMs"). */
function foCounter_(key, ttl) {
  const c = CacheService.getScriptCache(), now = Date.now(), v = String(c.get(key) || '').split('|');
  let n = Number(v[0]) || 0, until = Number(v[1]) || 0;
  if (!until || until <= now) { n = 0; until = now + ttl * 1000; }
  n++; c.put(key, n + '|' + until, Math.max(1, Math.ceil((until - now) / 1000)));
  return n;
}
function foCounterValue_(key) { const v = String(CacheService.getScriptCache().get(key) || '').split('|'); return Number(v[1]) > Date.now() ? Number(v[0]) || 0 : 0; }
/** Run from the Apps Script editor if the founder is locked out by the sign-in limits (codes per hour, wrong passphrases). */
function foResetSignInLimits() { CacheService.getScriptCache().removeAll(['FO_OTPSENDS', 'FO_PASSFAIL']); console.log('Sign-in limits reset: you can request a new code now.'); }

function foLoginStart_(b) {
  const generic = { ok: false, error: 'That email and passphrase do not match.' };
  const cache = CacheService.getScriptCache();
  if (foCounterValue_('FO_PASSFAIL') >= FO.PASS_FAILS_PER_HOUR) return { ok: false, error: 'Sign-in is paused for up to an hour after repeated wrong attempts.' };
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120), u = foUser_(email);
  const pass = String(b.passphrase || '');
  let purpose = 'login';
  if (!u) { foPbkdf2_(pass || 'x', 'decoy', FO.PASS_ROUNDS); foFail_(email, 'unknown email'); return generic; }   // same work either way
  if (!u.pass_hash) purpose = 'setup';   // first sign-in: the email code proves ownership, then a passphrase is chosen
  else if (!foSafeEqual_(foPbkdf2_(pass, u.pass_salt, FO.PASS_ROUNDS), u.pass_hash)) { foFail_(email, 'wrong passphrase'); return generic; }
  if (purpose === 'login' && foDeviceOk_(b.device, u.email)) {   // this browser passed an email code in the last 24 hours: no new code
    const s = foNewSession_(u);
    foAudit_(u.email, 'login', 'passphrase on a trusted device', 'ok');
    return { ok: true, token: s.token, user: { email: u.email, name: u.name, role: u.role }, idleMin: FO.SESSION_IDLE_MIN, trusted: true };
  }
  return foSendChallenge_(u, purpose);
}
/** Forgot passphrase: a code goes to the account's own email; after it, a new passphrase is chosen and every other session ends.
 *  The reply looks the same whether or not the email has an account, so the form cannot be used to find out who has one. */
function foLoginReset_(b) {
  if (foCounter_('FO_RESETS', 3600) > FO.RESETS_PER_HOUR) return { ok: false, error: 'Too many reset requests. Please wait an hour.' };
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120), u = foUser_(email);
  if (!u) { foAudit_(email || '(blank)', 'reset_requested', 'unknown email', 'denied'); return { ok: true, challenge: foRandom_(), purpose: 'reset', to: foMask_(email.indexOf('@') > 0 ? email : 'x@x'), expiresIn: FO.OTP_TTL_S }; }
  foAudit_(u.email, 'reset_requested', '', 'ok');
  return foSendChallenge_(u, 'reset');
}
/** Website "Call me back" (the enquiry form in assets/js/main.js). No sign-in, so it only ever ADDS a new CRM lead (stage "new",
 *  follow-up today) and emails the founder; it can read nothing. Needs the visitor's consent tick; honeypot; one request per number
 *  per 30 minutes; CALLBACKS_PER_HOUR overall. The website's privacy notice (policies.html#privacy) describes this. */
const FO_CB_VILLAS = ['Divinestay', 'AP Suite', 'Om Shanti Stay', 'Villa Aranya', 'Rudrangan Suites'];
function foCallback_(b) {
  if (b.website) return { ok: true };   // spam trap
  if (b.consent !== true) return { ok: false, error: 'Please tick the box so we may call you.' };
  const d = String(b.phone || '').replace(/\D/g, '').replace(/^0+/, '');
  const phone = /^[6-9]\d{9}$/.test(d) ? '+91 ' + d.slice(0, 5) + ' ' + d.slice(5) : /^91[6-9]\d{9}$/.test(d) ? '+91 ' + d.slice(2, 7) + ' ' + d.slice(7) : /^[1-9]\d{10,14}$/.test(d) ? '+' + d : '';
  if (!phone) return { ok: false, error: 'Please enter a 10-digit mobile number.' };
  const c = CacheService.getScriptCache(), key = 'cb:' + d.slice(-10);
  if (c.get(key)) return { ok: true, duplicate: true };
  if (foCounter_('FO_CALLBACKS', 3600) > FO.CALLBACKS_PER_HOUR) return { ok: false, error: 'We are getting many requests right now. Please WhatsApp us instead.' };
  c.put(key, '1', 1800);
  const txt = (v, n) => foClean_(v, n).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const villa = FO_CB_VILLAS.indexOf(b.villa) >= 0 ? b.villa : '';
  const nights = Math.min(60, Math.max(0, Math.floor(Number(b.nights) || 0))), guests = Math.min(80, Math.max(0, Math.floor(Number(b.guests) || 0)));
  const name = txt(b.name, 60), page = txt(b.page, 80).replace(/[^\w\/.-]/g, '');
  const notes = ['Call-back requested on the website' + (page ? ' (' + page + ')' : '') + ' at ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM, h:mm a') + ' IST.',
    b.elders === true ? 'Travelling with elders.' : '', txt(b.extras, 200) ? 'Also needs: ' + txt(b.extras, 200) + '.' : '', txt(b.request, 400) ? 'Request: ' + txt(b.request, 400) : ''].filter(String).join(' ');
  const rec = { lead_id: '', name, phone, email: '', source: 'Website call-back', villa, checkin: foDate_(b.checkin) || '', nights: nights || '', guests: guests || '',
    stage: 'new', value_inr: '', next_followup: Utilities.formatDate(new Date(), FO.TZ, 'yyyy-MM-dd'), lost_reason: '', notes };
  // where the visitor came from, as separate fields (paths and hosts only; never a full URL with its query)
  const path = v => txt(v, 160).replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/[^\w\/.%-]/g, '');
  const tag = v => txt(v, 80).replace(/[^\w .:+\/-]/g, '');
  rec.page = page; rec.landing_page = path(b.landing || b.landing_page);
  rec.referrer = txt(b.referrer, 160).replace(/^https?:\/\//i, '').replace(/[\/?#].*$/, '').replace(/[^\w.-]/g, '').slice(0, 80);
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(k => { rec[k] = tag(b[k]); });
  rec.source_code = txt(b.source_code, 90).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const out = foUpsert_('CrmLeads', 'lead_id', 'LEAD', rec, { email: 'website' }, null);
  const to = PropertiesService.getScriptProperties().getProperty('FO_FOUNDER_EMAIL');
  if (to && out.record) {
    try {
      MailApp.sendEmail({ to, subject: 'Call back: ' + (name || phone) + (villa ? ' · ' + villa : '') + (rec.checkin ? ' · ' + rec.checkin : ''),
        body: 'A website visitor asked you to call them back.\n\nName: ' + (name || '(not given)') + '\nPhone: ' + phone + '\nVilla: ' + (villa || 'help me choose') +
          '\nCheck-in: ' + (rec.checkin || '-') + (nights ? ', ' + nights + ' night' + (nights === 1 ? '' : 's') : '') + (guests ? '\nGuests: ' + guests : '') + '\n\n' + notes +
          '\n\nSaved as a new lead in Founder OS → CRM: https://www.apvillasandresorts.in/founder/#/crm' });
    } catch (e) {}
  }
  return out.record ? { ok: true } : { ok: false, error: 'Could not save. Please WhatsApp us.' };
}
function foFail_(email, why) {
  const n = foCounter_('FO_PASSFAIL', 3600);
  foAudit_(email || '(blank)', 'login_failed', why, 'denied');
  if (n === FO.PASS_FAILS_PER_HOUR) {
    const to = PropertiesService.getScriptProperties().getProperty('FO_FOUNDER_EMAIL');
    if (to) MailApp.sendEmail(to, 'AP Villas Founder OS: sign-in paused', 'There were ' + n + ' wrong sign-in attempts in the last hour, so sign-in is paused for up to an hour. If this was not you, nothing else is needed: your passphrase and email code are still required.\n\nTime: ' + foNow_());
  }
}
/** A wrong machine key (agent / automation): its own counter, so it can never pause the founder's sign-in. Audited up to 20 an hour. */
function foKeyFail_(scope, why) {
  const n = foCounter_('FO_KEYFAIL_' + scope, 3600);
  if (n <= 20) foAudit_(scope, 'key_refused', why, 'denied');
  return n;
}
/** True when a scope has seen too many wrong keys this hour: refuse at once, before any other work. */
function foKeyLocked_(scope) { return foCounterValue_('FO_KEYFAIL_' + scope) > 120; }
function foSendChallenge_(u, purpose) {
  if (foCounter_('FO_OTPSENDS', 3600) > FO.OTP_SENDS_PER_HOUR) return { ok: false, error: 'Too many codes sent. Please wait an hour.' };
  const id = foRandom_(), otp = foOtp_(), now = Date.now();
  const ch = { email: u.email, purpose, digest: foHmac_(id + ':' + otp), tries: 0, created: now, sent: now };
  CacheService.getScriptCache().put('FO_C_' + id, JSON.stringify(ch), FO.OTP_TTL_S + 30);
  foMailOtp_(u.email, otp, purpose);
  foAudit_(u.email, 'otp_sent', purpose, 'ok');
  return { ok: true, challenge: id, purpose, to: foMask_(u.email), expiresIn: FO.OTP_TTL_S };
}
function foMailOtp_(to, otp, purpose) {
  const when = Utilities.formatDate(new Date(), FO.TZ, 'd MMM yyyy, h:mm a') + ' IST';
  MailApp.sendEmail({
    to, name: 'AP Villas Founder OS', subject: 'Your AP Villas sign-in code' + (purpose === 'reset' ? ' (passphrase reset)' : ''),
    body: 'Your one-time sign-in code is ' + otp + '\n\nIt expires in 5 minutes and works once. Requested ' + when + (purpose === 'setup' ? ' (first sign-in: you will choose a passphrase next).' : purpose === 'reset' ? ' to reset your passphrase: you will choose a new one next.' : '.') + '\nIf you did not ask for this, ignore this email: nothing changes and nobody can get in without the code.',
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:440px;margin:auto;padding:24px;border:1px solid #DDE6E0;border-radius:14px">' +
      '<div style="font:700 12px Arial;letter-spacing:2px;color:#9A7A2E">AP VILLAS FOUNDER OS</div>' +
      '<p style="color:#1C2421;font-size:15px">Your one-time sign-in code:</p>' +
      '<div style="font:700 34px/1 monospace;letter-spacing:8px;color:#0F3D2E;background:#F3F7F4;border-radius:10px;padding:16px;text-align:center">' + otp + '</div>' +
      '<p style="color:#55605B;font-size:13px">Expires in 5 minutes and works once. Requested ' + when + '.' + (purpose === 'setup' ? ' First sign-in: you will choose a passphrase next.' : purpose === 'reset' ? ' Passphrase reset: you will choose a new passphrase next.' : '') + '</p>' +
      '<p style="color:#55605B;font-size:12px">Did not try to sign in? Ignore this email; nobody can get in without this code.</p></div>',
  });
}
function foLoginResend_(b) {
  const key = 'FO_C_' + String(b.challenge || ''), cache = CacheService.getScriptCache(), raw = cache.get(key);
  if (!raw) return { ok: false, error: 'This code request has expired. Please start again.' };
  const ch = JSON.parse(raw);
  if (Date.now() - ch.sent < FO.OTP_RESEND_GAP_S * 1000) return { ok: false, error: 'Please wait a minute before asking for another code.', wait: Math.ceil((FO.OTP_RESEND_GAP_S * 1000 - (Date.now() - ch.sent)) / 1000) };
  cache.remove(key);   // the old code stops working
  return foSendChallenge_({ email: ch.email }, ch.purpose);
}
function foLoginVerify_(b) {
  const key = 'FO_C_' + String(b.challenge || ''), cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const raw = cache.get(key);
    if (!raw) return { ok: false, error: 'This code has expired or was already used. Please start again.', restart: true };
    const ch = JSON.parse(raw);
    if (Date.now() - ch.created > FO.OTP_TTL_S * 1000) { cache.remove(key); return { ok: false, error: 'This code has expired. Please start again.', restart: true }; }
    const otp = String(b.otp || '').replace(/\D/g, '');
    if (otp.length !== 6 || !foSafeEqual_(foHmac_(String(b.challenge) + ':' + otp), ch.digest)) {
      ch.tries++;
      foAudit_(ch.email, 'otp_failed', 'try ' + ch.tries, 'denied');
      if (ch.tries >= FO.OTP_MAX_TRIES) { cache.remove(key); return { ok: false, error: 'Too many wrong codes. Please start again.', restart: true }; }
      cache.put(key, JSON.stringify(ch), Math.max(30, FO.OTP_TTL_S - Math.floor((Date.now() - ch.created) / 1000)));
      return { ok: false, error: 'That code is not right. ' + (FO.OTP_MAX_TRIES - ch.tries) + ' tries left.' };
    }
    const u = foUser_(ch.email); if (!u) { cache.remove(key); return { ok: false, error: 'Account is not active.', restart: true }; }
    if (ch.purpose === 'setup' || ch.purpose === 'reset') {
      const np = String(b.newPassphrase || '');
      if (np.length < FO.PASS_MIN) return { ok: false, error: 'Choose a passphrase of at least ' + FO.PASS_MIN + ' characters.', needPassphrase: true };
      foSetPass_(u, np);
      if (ch.purpose === 'reset') foAfterReset_(u);
    }
    cache.remove(key);   // one-time use: the same code can never be replayed
    const s = foNewSession_(u);
    foAudit_(u.email, 'login', ch.purpose === 'setup' ? 'first sign-in, passphrase set' : ch.purpose === 'reset' ? 'passphrase reset with email code' : 'passphrase + email code', 'ok');
    return { ok: true, token: s.token, user: { email: u.email, name: u.name, role: u.role }, idleMin: FO.SESSION_IDLE_MIN, device: foNewDevice_(u) };
  } finally { lock.releaseLock(); }
}
/** After a reset: sign out every device that was signed in with the old passphrase, and tell the account by email. */
function foAfterReset_(u) {
  const p = PropertiesService.getScriptProperties(); let n = 0;
  foSessionKeys_().forEach(k => { const s = JSON.parse(p.getProperty(k) || '{}'); if (s.email === u.email) { p.deleteProperty(k); n++; } });
  foForgetDevices_(u.email);
  foAudit_(u.email, 'passphrase_reset', n + ' old sessions ended', 'ok');
  MailApp.sendEmail(u.email, 'AP Villas Founder OS: your passphrase was changed', 'Your Founder OS passphrase was reset with an email code on ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM yyyy, h:mm a') + ' IST, and every other signed-in device was signed out.\n\nIf this was not you, someone can read this mailbox: change your email password first, then reset the passphrase again.');
}
function foSetPass_(u, pass) {
  const salt = foRandom_();
  u.pass_salt = salt; u.pass_hash = foPbkdf2_(pass, salt, FO.PASS_ROUNDS); u.pass_set_at = foNow_();
  foUpdate_('Users', u._row, u);
}

// ---------------------------------------------------------------- sessions (server-side, revocable) ----------------
function foNewSession_(u) {
  const token = foRandom_() + foRandom_(), now = Date.now();
  PropertiesService.getScriptProperties().setProperty('FO_S_' + foHmac_(token).slice(0, 40), JSON.stringify({ email: u.email, role: u.role, created: now, last: now, rotated: now }));
  return { token };
}
function foSessionKeys_() { return Object.keys(PropertiesService.getScriptProperties().getProperties()).filter(k => k.indexOf('FO_S_') === 0); }
/** Trusted devices: a random secret the browser keeps after a correct email code. With it (and the right passphrase) the next
 *  sign-in within DEVICE_TRUST_H needs no new code. Stored only as a keyed digest; a passphrase reset or "sign out everywhere" ends them. */
function foNewDevice_(u) {
  const dev = foRandom_() + foRandom_();
  PropertiesService.getScriptProperties().setProperty('FO_D_' + foHmac_('dev:' + dev).slice(0, 40), JSON.stringify({ email: u.email, created: Date.now() }));
  return dev;
}
function foDeviceOk_(dev, email) {
  if (!dev || String(dev).length < 40) return false;
  const p = PropertiesService.getScriptProperties(), key = 'FO_D_' + foHmac_('dev:' + String(dev)).slice(0, 40), raw = p.getProperty(key);
  if (!raw) return false;
  const d = JSON.parse(raw);
  if (Date.now() - d.created > FO.DEVICE_TRUST_H * 3600000) { p.deleteProperty(key); return false; }
  return d.email === email;
}
function foForgetDevices_(email) {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties(), now = Date.now(); let n = 0;
  Object.keys(all).filter(k => k.indexOf('FO_D_') === 0).forEach(k => { const d = JSON.parse(all[k] || '{}'); if ((email && d.email === email) || now - d.created > FO.DEVICE_TRUST_H * 3600000) { p.deleteProperty(k); n++; } });
  return n;
}
/** Checks a token; expires idle/old sessions; issues a rotated token every SESSION_ROTATE_MIN minutes (old one stays valid 2 minutes). */
function foAuth_(token) {
  if (!token || String(token).length < 40) return { ok: false };
  const p = PropertiesService.getScriptProperties(), key = 'FO_S_' + foHmac_(String(token)).slice(0, 40), raw = p.getProperty(key);
  if (!raw) return { ok: false };
  const s = JSON.parse(raw), now = Date.now();
  if (s.graceUntil && now > s.graceUntil) { p.deleteProperty(key); return { ok: false }; }
  if (now - s.last > FO.SESSION_IDLE_MIN * 60000 || now - s.created > FO.SESSION_MAX_H * 3600000) { p.deleteProperty(key); return { ok: false, expired: true }; }
  const u = foUserLite_(s.email); if (!u) { p.deleteProperty(key); return { ok: false }; }
  let rotate = null;
  if (!s.graceUntil && now - s.rotated > FO.SESSION_ROTATE_MIN * 60000) {
    rotate = foRandom_() + foRandom_();
    p.setProperty('FO_S_' + foHmac_(rotate).slice(0, 40), JSON.stringify({ email: s.email, role: u.role, created: s.created, last: now, rotated: now }));
    s.graceUntil = now + 120000;
  }
  s.last = now; p.setProperty(key, JSON.stringify(s));
  return { ok: true, user: { email: u.email, name: u.name, role: u.role }, rotate, key };
}
function foLogout_(b, user, sess) { PropertiesService.getScriptProperties().deleteProperty(sess.key); foAudit_(user.email, 'logout', '', 'ok'); return { ok: true }; }
function foLogoutAll_(b, user) {
  const p = PropertiesService.getScriptProperties(); let n = 0;
  foSessionKeys_().forEach(k => { const s = JSON.parse(p.getProperty(k) || '{}'); if (s.email === user.email) { p.deleteProperty(k); n++; } });
  foForgetDevices_(user.email);   // everywhere means every device: the next sign-in needs an email code again
  foAudit_(user.email, 'logout_all', n + ' sessions', 'ok'); return { ok: true, ended: n };
}
function foSessionsList_(b, user, sess) {
  const p = PropertiesService.getScriptProperties();
  return { sessions: foSessionKeys_().map(k => ({ k, s: JSON.parse(p.getProperty(k) || '{}') })).filter(x => x.s.email === user.email && !x.s.graceUntil)
    .map(x => ({ current: x.k === sess.key, started: new Date(x.s.created).toISOString(), lastActive: new Date(x.s.last).toISOString() })) };
}
function foChangePass_(b, user) {
  const u = foUser_(user.email);
  if (!foSafeEqual_(foPbkdf2_(String(b.current || ''), u.pass_salt, FO.PASS_ROUNDS), u.pass_hash)) { foAudit_(user.email, 'passphrase_change', 'wrong current', 'denied'); return { ok: false, error: 'Current passphrase is not right.' }; }
  if (String(b.next || '').length < FO.PASS_MIN) return { ok: false, error: 'Choose at least ' + FO.PASS_MIN + ' characters.' };
  foSetPass_(u, String(b.next));
  foAudit_(user.email, 'passphrase_change', '', 'ok');
  return { ok: true };
}
/** Hourly tidy-up of expired sessions (called from foHourly via the sync). */
function foPruneSessions_() {
  const p = PropertiesService.getScriptProperties(), now = Date.now();
  foSessionKeys_().forEach(k => { const s = JSON.parse(p.getProperty(k) || '{}'); if ((s.graceUntil && now > s.graceUntil) || now - s.last > FO.SESSION_IDLE_MIN * 60000 || now - s.created > FO.SESSION_MAX_H * 3600000) p.deleteProperty(k); });
  foForgetDevices_(null);   // expired trusted devices
}

// ---------------------------------------------------------------- API router (called from doPost in Code.gs for actions starting "f.") ----------------
function foRoutes_() {
  // [handler, minimum role]
  return {
    'f.logout': [foLogout_, 'viewer'], 'f.logout.all': [foLogoutAll_, 'viewer'], 'f.sessions': [foSessionsList_, 'viewer'], 'f.passphrase': [foChangePass_, 'viewer'],
    'f.data': [foDataLoad_, 'viewer'], 'f.audit': [foAuditList_, 'founder'],
    'f.sync': [foSyncNow_, 'manager'], 'f.booking.save': [foCmAfter_(foBookingSave_), 'manager'], 'f.booking.note': [foBookingNote_, 'manager'], 'f.booking.unit': [foBookingUnit_, 'manager'],
    'f.booking.history': [foBookingHistory_, 'viewer'], 'f.bookings.delete.request': [foBookingsDeleteRequest_, 'founder'], 'f.bookings.delete.confirm': [foBookingsDeleteConfirm_, 'founder'], 'f.payment.add': [foPaymentAdd_, 'manager'], 'f.payment.settle': [foPaymentSettle_, 'manager'],
    'f.block.save': [foCmAfter_(foBlockSave_), 'manager'], 'f.block.delete': [foCmAfter_(foBlockDelete_), 'manager'],
    'f.exception.resolve': [foExceptionResolve_, 'manager'], 'f.import.rows': [foImportRows_, 'manager'],
    'f.channel.save': [foChannelSave_, 'founder'],
    // phases 5–10
    'f.chart.save': [foChartSave_, 'manager'], 'f.chart.delete': [(b, u) => foDelete_('Charts', 'chart_id', b.chart_id, u), 'manager'],
    'f.dashboard.save': [foDashboardSave_, 'manager'], 'f.dashboard.delete': [(b, u) => foDelete_('Dashboards', 'dashboard_id', b.dashboard_id, u), 'manager'],
    'f.expense.save': [foExpenseSave_, 'manager'], 'f.expense.delete': [(b, u) => foDelete_('Expenses', 'expense_id', b.expense_id, u), 'founder'],
    'f.budget.save': [foBudgetSave_, 'founder'], 'f.budget.delete': [(b, u) => foDelete_('Budgets', 'budget_id', b.budget_id, u), 'founder'],
    'f.event.save': [foEventSave_, 'manager'], 'f.event.delete': [(b, u) => foDelete_('Events', 'event_id', b.event_id, u), 'manager'],
    'f.decision.save': [foDecisionSave_, 'founder'], 'f.settings.save': [foSettingsSave_, 'founder'],
    'f.report.run': [foReportRun_, 'manager'], 'f.report.get': [foReportGet_, 'viewer'], 'f.ga4': [foGa4Api_, 'viewer'], 'f.ga4.visits': [foGa4VisitsApi_, 'viewer'],
    // market intelligence + pricing
    'f.market.save': [foMarketSave_, 'manager'], 'f.market.delete': [foMarketDelete_, 'manager'], 'f.market.import': [(b, u) => foMarketImport_(b, u.email), 'manager'],
    'f.pricing.settings': [foPricingSettingsSave_, 'founder'],
    'f.automation.create': [foAutomationCreate_, 'founder'], 'f.automation.revoke': [foAutomationRevoke_, 'founder'],
    // SEO & marketing (FoSearch.gs)
    'f.health': [foHealth_, 'viewer'],
    'f.hr.emp.save': [foHrEmpSave_, 'manager'], 'f.hr.emp.delete': [foHrEmpDelete_, 'founder'], 'f.hr.pay.save': [foHrPaySave_, 'manager'], 'f.hr.pay.delete': [foHrPayDelete_, 'founder'],
    'f.hr.review.save': [foHrReviewSave_, 'manager'], 'f.hr.review.delete': [(b, u) => foDelete_('EmployeeReviews', 'review_id', b.review_id, u), 'founder'],
    'f.crm.log': [foCrmLog_, 'manager'], 'f.crm.email': [foCrmEmail_, 'manager'], 'f.crm.lead.save': [foCrmLeadSave_, 'manager'], 'f.crm.lead.touch': [foCrmLeadTouch_, 'manager'], 'f.crm.remind.now': [(b, u) => ({ result: foCrmRemind_({ force: b.slot || 'am' }) }), 'founder'], 'f.crm.lead.delete': [(b, u) => foDelete_('CrmLeads', 'lead_id', b.lead_id, u), 'founder'],
    'f.crm.task.save': [foCrmTaskSave_, 'manager'], 'f.crm.task.delete': [(b, u) => foDelete_('CrmTasks', 'task_id', b.task_id, u), 'manager'],
    'f.crm.template.save': [foCrmTemplateSave_, 'manager'], 'f.crm.template.delete': [(b, u) => foDelete_('CrmTemplates', 'template_id', b.template_id, u), 'manager'], 'f.brain.ask': [foBrainAsk_, 'manager'], 'f.brain.act': [foBrainAct_, 'manager'], 'f.brain.status': [() => ({ result: foBrainStatus_() }), 'viewer'],
    // AP Channel Manager (FoChannels.gs)
    'f.inv.bundle': [b => foInvBundle_(b), 'founder'], 'f.inv.holding.save': [foInvHoldingSave_, 'founder'], 'f.inv.holding.delete': [(b, u) => foDelete_('InvHoldings', 'holding_id', b.holding_id, u), 'founder'],
    'f.inv.txn.save': [foInvTxnSave_, 'founder'], 'f.inv.txn.delete': [(b, u) => foDelete_('InvTxns', 'txn_id', b.txn_id, u), 'founder'],
    'f.inv.account.save': [foInvAccountSave_, 'founder'], 'f.inv.order.place': [foInvOrderPlace_, 'founder'], 'f.inv.order.cancel': [foInvOrderCancel_, 'founder'],
    'f.inv.watch.add': [foInvWatchAdd_, 'founder'], 'f.inv.watch.remove': [foInvWatchRemove_, 'founder'], 'f.inv.ipo.save': [foInvIpoSave_, 'founder'], 'f.inv.ipo.delete': [(b, u) => foDelete_('InvIpos', 'ipo_id', b.ipo_id, u), 'founder'],
    'f.inv.profile.save': [foInvProfileSave_, 'founder'], 'f.inv.strategy.save': [foInvStrategySave_, 'founder'], 'f.inv.strategy.delete': [foInvStrategyDelete_, 'founder'], 'f.inv.strategy.paper': [foInvStrategyPaper_, 'founder'],
    'f.inv.model.rollback': [foInvRollback_, 'founder'], 'f.inv.settings.set': [foInvSettingsSave_, 'founder'], 'f.inv.valuation.save': [foInvValuationSave_, 'founder'], 'f.inv.valuation.delete': [foInvValuationDelete_, 'founder'], 'f.inv.key': [foInvKeyCreate_, 'founder'], 'f.inv.key.revoke': [foInvKeyRevoke_, 'founder'],
    'f.cm.listings.add': [foCmListingsAdd_, 'founder'], 'f.cm.listings.update': [foCmListingsUpdate_, 'founder'], 'f.cm.listings.delete': [(b, u) => foDelete_('Listings', 'listing_id', b.listing_id, u), 'founder'],
    'f.cm.calendar': [b => foCmCalendar_(b), 'viewer'], 'f.cm.ratedesk': [b => foCmRatedesk_(b), 'viewer'],
    'f.cm.jobs.propose': [foCmJobsPropose_, 'founder'], 'f.cm.jobs.approve': [foCmJobsApprove_, 'founder'], 'f.cm.jobs.cancel': [foCmJobsCancel_, 'founder'], 'f.cm.jobs.retry': [foCmJobsRetry_, 'founder'],
    'f.cm.settings.set': [foCmSettingsSet_, 'founder'], 'f.cm.killswitch': [foCmKillswitch_, 'founder'], 'f.cm.ical.token': [foCmIcalToken_, 'founder'],
    'f.cm.jobs.done': [foCmJobsManualDone_, 'manager'], 'f.cm.bulk': [foCmBulk_, 'founder'], 'f.cm.units': [foCmUnitsSet_, 'founder'],
    'f.cm.plan.save': [foCmPlanSave_, 'founder'], 'f.cm.earn.set': [foCmEarnSet_, 'founder'], 'f.cm.earn.calibrate': [foCmEarnCalibrate_, 'founder'], 'f.cm.sched.save': [foCmSchedSave_, 'founder'], 'f.cm.sched.preview': [foCmSchedPreviewRoute_, 'founder'], 'f.cm.sched.set': [foCmSchedSet_, 'founder'], 'f.cm.occ.profile': [foCmOccProfileSet_, 'founder'], 'f.cm.occ.save': [foCmOccSave_, 'founder'], 'f.cm.plan.delete': [(b, u) => foDelete_('RatePlans', 'plan_id', b.plan_id, u), 'founder'], 'f.cm.agent.key': [foCmAgentKeyCreate_, 'founder'], 'f.cm.signin.set': [foCmSigninSet_, 'founder'], 'f.cloud.save': [foCloudSave_, 'founder'], 'f.cloud.clear': [foCloudClear_, 'founder'], 'f.cloud.run': [foCloudRun_, 'founder'], 'f.cloud.sso': [foCloudSso_, 'founder'], 'f.cm.reconcile': [(b, u) => ({ result: foCmReconcile_(u.email) }), 'founder'], 'f.cm.agent.revoke': [foCmAgentKeyRevoke_, 'founder'], 'f.cm.sync': [(b, u) => ({ result: foCmSyncAvailability_(u.email) }), 'manager'],
    // Live Pricing Desk (FoSignals.gs)
    'f.pricing.today': [(b, u) => foDeskView_(b, u, 'today'), 'viewer'], 'f.pricing.calendar': [(b, u) => foDeskView_(b, u, 'calendar'), 'viewer'], 'f.pricing.date': [(b, u) => foDeskView_(b, u, 'date'), 'viewer'],
    'f.comp.list': [(b, u) => foDeskView_(b, u, 'comp'), 'viewer'], 'f.comp.changes': [(b, u) => foDeskView_(b, u, 'changes'), 'viewer'], 'f.signals.health': [(b, u) => foDeskView_(b, u, 'health'), 'viewer'],
    'f.pricing.decide': [foDeskDecide_, 'manager'], 'f.ratecheck.save': [foRateCheckSave_, 'manager'], 'f.signals.import': [(b, u) => foSignalsImport_(b, u.email), 'manager'],
    'f.comp.rerank': [(b, u) => ({ result: foCompRerank_(foToday_()) }), 'manager'], 'f.desk.settings': [foDeskSettingsSave_, 'founder'],
    'f.gsc': [foGscApi_, 'viewer'], 'f.seo.audit': [foSeoAudit_, 'manager'], 'f.campaign.report': [foCampaignReport_, 'viewer'],
    'f.seo.keyword.save': [foSeoKeywordSave_, 'manager'], 'f.seo.keyword.delete': [(b, u) => foDelete_('SeoKeywords', 'keyword_id', b.id, u), 'manager'],
    'f.seo.topic.save': [foSeoTopicSave_, 'manager'], 'f.blog.suggest': [b => ({ result: foBlogSuggest_(foToday_()) }), 'manager'], 'f.blog.accept': [foBlogAccept_, 'founder'], 'f.blog.skip': [foBlogSkip_, 'manager'], 'f.blog.status': [() => ({ result: foBlogStatus_() }), 'viewer'], 'f.seo.topic.delete': [(b, u) => foDelete_('SeoTopics', 'topic_id', b.id, u), 'manager'],
    'f.campaign.save': [foCampaignSave_, 'manager'], 'f.campaign.delete': [(b, u) => foDelete_('Campaigns', 'campaign_id', b.id, u), 'manager'],
    ...(typeof foGrowthRoutes_ === 'function' ? foGrowthRoutes_() : {}),   // Growth & Strategy (FoGrowth.gs)
    ...(typeof foStaffRoutes_ === 'function' ? foStaffRoutes_() : {}),   // Staff & housekeeping (FoStaff.gs): staff logins, photo review, bills
    ...(typeof foAccountRoutes_ === 'function' ? foAccountRoutes_() : {}),   // Account settings (FoAccount.gs): passphrase change by email code, passkeys
    ...(typeof foCamRoutes_ === 'function' ? foCamRoutes_() : {}),   // EZVIZ cameras (FoCameras.gs): live view for founder and managers, never stored
    ...(typeof foSpayAdminRoutes_ === 'function' ? foSpayAdminRoutes_() : {}),   // Payments the caretaker recorded (FoStaffPay.gs): list, screenshot, cash received
    ...(typeof foBfRoutes_ === 'function' ? foBfRoutes_() : {}),   // Breakfast menu (FoBreakfast.gs): the founder edits the guest menu
  };
}
/** A saved booking or block closes / re-opens the villa's other channels straight away (AP Channel Manager), not just on the hourly run. */
function foCmAfter_(fn) {
  return (b, u, sess) => { const out = fn(b, u, sess); if (out && out.ok !== false && typeof foCmSyncAvailability_ === 'function') { try { if (foRows_('Listings').some(l => l.role === 'own')) foCmSyncAvailability_(u.email); } catch (e) {} } return out; };
}
function foApi_(b) {
  const a = String(b.action || '');
  try {
    if (a === 'f.login.start') return foLoginStart_(b);
    if (a === 'f.login.verify') return foLoginVerify_(b);
    if (a === 'f.login.resend') return foLoginResend_(b);
    if (a === 'f.login.reset') return foLoginReset_(b);
    if (a === 'f.callback') return foCallback_(b);   // public website form: adds a CRM lead only
    if (a === 'f.bf.menu' || a === 'f.bf.order') return typeof foBfPublicApi_ === 'function' ? foBfPublicApi_(b) : { ok: false, error: 'Unknown action.' };   // guest breakfast page (FoBreakfast.gs): one booking, by its signed key only
    if (a.indexOf('f.login.pk.') === 0) return typeof foPasskeyLoginApi_ === 'function' ? foPasskeyLoginApi_(b) : { ok: false, error: 'Unknown action.' };   // Face ID / fingerprint sign-in (FoAccount.gs)
    if (a.indexOf('f.st.') === 0) return typeof foStaffApi_ === 'function' ? foStaffApi_(b) : { ok: false, code: 'unknown', error: 'Unknown action.' };   // staff portal (FoStaff.gs): own sign-in and sessions, never founder routes
    if (b.agent_key && !b.token) return foAgentApi_(b);   // channel agent (FoChannels.gs): jobs and channel reads only, never guests
    if ((b.markets_key || b.gh_oidc) && !b.token && typeof foMarketsApi_ === 'function') return foMarketsApi_(b);   // markets engine (FoInvest.gs): paper orders + snapshot only, never real holdings
    if (b.key && !b.token) return foMachineApi_(b);   // automation key (FoMarket.gs): a few machine-only actions, no guest data
    const sess = foAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, error: 'Your session has ended. Please sign in again.' };
    const r = foRoutes_()[a]; if (!r) return { ok: false, error: 'Unknown action.' };
    if ((FO.ROLES[sess.user.role] || 0) < FO.ROLES[r[1]]) { foAudit_(sess.user.email, 'forbidden', a, 'denied'); return { ok: false, error: 'Your role cannot do this.' }; }
    const out = r[0](b, sess.user, sess) || {};
    foFlush_();
    if (out.ok === undefined) out.ok = true;
    if (sess.rotate) out.rotate = sess.rotate;
    return out;
  } catch (e) {
    foAudit_('system', 'error', a + ': ' + String(e && e.message || e).slice(0, 300), 'error');
    return { ok: false, error: 'Something went wrong on the server. It has been logged.' };
  }
}
function foAuditList_() { return { audit: foRows_('Audit').slice(-300).reverse().map(r => { delete r._row; return r; }) }; }
