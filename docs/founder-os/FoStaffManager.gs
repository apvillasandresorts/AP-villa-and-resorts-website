/**
 * AP Villas Founder OS · Staff manager (paste as a new file "FoStaffManager" after FoStaff).
 *
 * A staff manager is a staff login (People & HR → Staff app → Logins, "Role: Staff manager") that signs in at /staff/ with a mobile
 * number and PIN like a caretaker, and also gets:
 *   - Cleanliness ("f.st.mgr.*"): today's board for their villas (score, guest-ready, photos missing, what the AI flagged), every
 *     photo of the day, approve a photo or send it back, approve an inspection or ask for a correction (the caretaker is emailed,
 *     exactly as when the founder decides), mark a reported problem fixed, run the AI check on unread photos;
 *   - Cameras ("f.st.cam.*", FoCameras.gs): only the cameras the founder marked "manager can see", in the villas this login may see.
 * Every decision is written with the manager's name ("staff:<mobile> <name>") in the photo, the inspection and the Audit tab.
 * A caretaker's token never reaches these routes: FoStaff.gs adds them only when the signed-in login has role "manager".
 */
const FO_STAFF_MGR = { PHOTOS_SHOWN: 160, DAYS_BACK: 7 };

function foStaffMgrRoutes_() {
  return {
    'f.st.mgr.board': foStaffMgrBoard_,
    'f.st.mgr.img': foStaffMgrImg_,
    'f.st.mgr.photo': foStaffMgrPhoto_,
    'f.st.mgr.inspect': foStaffMgrInspect_,
    'f.st.mgr.issue': foStaffMgrIssue_,
    'f.st.mgr.recheck': (b, st) => { const n = foStaffRecheck_(8); foAudit_(foStaffActor_(st), 'staff_mgr_recheck', String(n), 'ok'); return { rechecked: n, board: foStaffMgrBoard_({}, st) }; },
    ...(typeof foCamStaffRoutes_ === 'function' ? foCamStaffRoutes_() : {}),
  };
}
/** The founder-side handlers take a "user": the manager acts under their staff name with the manager role. */
function foStaffMgrUser_(st) { return { email: foStaffActor_(st), role: 'manager' }; }
function foStaffMgrPlaceKeys_(st) { return foStaffPlaces_(st).map(p => p.key); }

/** Everything the manager checks today, for the villas this login may see. Never money, never guest phone numbers. */
function foStaffMgrBoard_(b, st) {
  const today = foToday_(), settings = foStaffSettings_(), keys = foStaffMgrPlaceKeys_(st), mine = x => keys.indexOf(x) >= 0;
  const rev = foStaffReview_(today, settings), places = foStaffPlaces_(st, settings);
  const photos = foRows_('StaffPhotos').filter(x => x.date === today && mine(x.place)).slice(-FO_STAFF_MGR.PHOTOS_SHOWN).map(x => Object.assign(foStaffPhotoLite_(x), { reviewed_by: String(x.reviewed_by || '').replace(/^staff:\d+\s*/, '') }));
  const from = foStaffAddDays_(today, -FO_STAFF_MGR.DAYS_BACK);
  const insp = foRows_('StaffInspections').filter(x => mine(x.place) && (x.status === 'submitted' || x.date >= from)).slice(-60).reverse().map(foStaffInspLite_);
  const hist = foRows_('StaffReviews').filter(r => r.date >= from && mine(r.place)).map(r => ({ date: r.date, place: r.place, score: foNum_(r.score) }));
  return {
    today, staff: foStaffLite_(st), places, ai: rev.ai,
    review: { score: (() => { const ps = rev.places.filter(p => mine(p.key)), need = ps.reduce((t, p) => t + p.need, 0); return need ? Math.round(ps.reduce((t, p) => t + p.score * p.need, 0) / need) : 100; })(),
      places: rev.places.filter(p => mine(p.key)).map(p => ({ key: p.key, name: p.name, score: p.score, status: p.status, need: p.need, have: p.have, missing: p.missing, arrival: p.arrival, unchecked: p.unchecked, flagged: p.flagged, week: p.week, items_missing: p.items_missing, items_missing_keys: p.items_missing_keys,
        issues: p.issues.map(i => ({ area: i.area, photo_id: i.photo_id, note_en: i.note_en, note_hi: i.note_hi })) })),
      prep: rev.prep.filter(x => places.some(p => p.name === x.place)) },
    readiness: foStaffReadiness_(today, settings).filter(r => mine(r.key)),
    inspections: insp, photos, history: hist,
    issues: foRows_('StaffIssues').filter(x => x.status !== 'fixed' && mine(x.place)).map(x => ({ issue_id: x.issue_id, place: x.place, text: x.text, severity: x.severity || (x.urgent === 'yes' ? 'high' : 'medium'), category: x.category || 'other', date: x.date, has_photo: !!x.file_id, by: String(x.created_by || '').replace(/^staff:\d+\s*/, '') })),
    cameras: typeof foCamReady_ === 'function' ? foCamReady_() : false,
  };
}
/** One photo (a caretaker's cleaning photo or a problem photo) from the private Drive folder, only for this manager's villas. */
function foStaffMgrImg_(b, st) {
  const keys = foStaffMgrPlaceKeys_(st), x = foRows_('StaffPhotos').find(r => r.photo_id === b.photo_id) || foRows_('StaffIssues').find(r => r.issue_id === b.photo_id);
  if (!x || keys.indexOf(x.place) < 0) return { ok: false, code: 'not_found', error: 'Photo not found.' };
  return foStaffAdminImg_({ photo_id: b.photo_id });
}
function foStaffMgrPhoto_(b, st) {
  const x = foRows_('StaffPhotos').find(r => r.photo_id === b.photo_id);
  if (!x || foStaffMgrPlaceKeys_(st).indexOf(x.place) < 0) return { ok: false, code: 'not_found', error: 'Photo not found.' };
  if (b.review === 'redo' && !String(b.note || '').trim()) return { ok: false, code: 'note', error: 'Write what to clean again.' };
  return foStaffAdminReview_({ photo_id: b.photo_id, review: b.review, note: b.note, area: b.area }, foStaffMgrUser_(st));
}
function foStaffMgrInspect_(b, st) {
  const x = foRows_('StaffInspections').find(r => r.insp_id === b.insp_id);
  if (!x || foStaffMgrPlaceKeys_(st).indexOf(x.place) < 0) return { ok: false, code: 'not_found', error: 'Inspection not found.' };
  if (String(x.submitted_by).indexOf('staff:' + st.login_id) === 0) return { ok: false, code: 'own', error: 'Another person approves your own cleaning.' };
  const r = foStaffAdminInspDecide_({ insp_id: b.insp_id, decision: b.decision, note: b.note, areas: b.areas }, foStaffMgrUser_(st));
  if (r && r.ok !== false && r.inspection) foStaffAlert_('Staff manager ' + (r.inspection.status === 'approved' ? 'approved' : 'asked for a correction at') + ' ' + ((foStaffPlaces_(null).find(p => p.key === x.place) || {}).name || x.place),
    (st.name || st.login_id) + (r.inspection.status === 'approved' ? ' approved the cleaning' : ' asked for a correction: ' + (r.inspection.decision_note || '')) + ' (' + x.place + ', ' + x.date + ', score ' + x.score + '/100).');
  return r;
}
function foStaffMgrIssue_(b, st) {
  const x = foRows_('StaffIssues').find(r => r.issue_id === b.issue_id);
  if (!x || foStaffMgrPlaceKeys_(st).indexOf(x.place) < 0) return { ok: false, code: 'not_found', error: 'Not found.' };
  return foStaffAdminIssueResolve_({ issue_id: b.issue_id, status: b.status, note: b.note }, foStaffMgrUser_(st));
}

/** A caretaker finished a villa: tell every active staff manager who may see that villa (their own email, their language). */
const FO_STAFF_MGR_MAIL = {
  hi: { subject: 'सफ़ाई जाँचें: {place} ({score}/100)', body: 'नमस्ते {name} जी,\n{who} ने {place} की सफ़ाई पूरी की ({time})।\nस्कोर: {score}/100{arrival}\n\nफोटो देखें और मंज़ूर करें या सुधार माँगें:\nhttps://www.apvillasandresorts.in/staff/#clean' },
  en: { subject: 'Check the cleaning: {place} ({score}/100)', body: 'Hello {name},\n{who} finished cleaning {place} ({time}).\nScore: {score}/100{arrival}\n\nSee the photos, then approve or ask for a correction:\nhttps://www.apvillasandresorts.in/staff/#clean' },
};
function foStaffMgrNotify_(place, st, rec, score) {
  try {
    foRows_('StaffLogins').filter(m => m.role === 'manager' && m.status === 'active' && m.email && m.login_id !== st.login_id && foStaffAllowed_(m, place.villa)).forEach(m => {
      const L = FO_STAFF_MGR_MAIL[m.lang === 'en' ? 'en' : 'hi'], o = { name: foStaffHi_(m, m.name || ''), who: foStaffHi_(m, st.name || st.login_id), place: foStaffHi_(m, place.name), score, time: Utilities.formatDate(new Date(), FO.TZ, 'HH:mm'),
        arrival: rec.arrival ? (m.lang === 'en' ? '\nNext guest arrives ' : '\nअगले मेहमान आएँगे ') + rec.arrival : '' };
      const fill = t => t.replace(/\{(\w+)\}/g, (x, k) => o[k] != null ? o[k] : x);
      foStaffMail_(m, fill(L.subject), fill(L.body));
    });
  } catch (e) {}
}
