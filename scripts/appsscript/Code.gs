/* ============================================================
   Ecological Registry -- Self-Enrolment Ramp backend
   Google Apps Script -- deploy as Web App:
     Execute as: Me
     Who has access: Anyone

   Handles two submission types, routed on payload.submission_type:
     (no type / 'enrolment') -> handleEnrolment()  -> Submissions sheet
     'opportunity_claim'     -> handleClaim()       -> Claims sheet

   Claims are routed BEFORE enrolment rate limits because a steward
   may legitimately claim several completed items in one sitting, and
   the per-email enrolment dedup (1/hr) would incorrectly block that.

   Enrolment hardening:
   - Global hourly rate limit via CacheService (20 submissions/hr)
   - Per-email hourly dedup (1 submission per email per hour)

   Claim hardening:
   - Separate global cap (40 claims/hr)
   - Per-email cap (10 claims/hr)
   - Sheet dedup: same garden + opportunity + steward still 'pending'
     is rejected regardless of time elapsed

   Note: shared-secret check was added and then reverted 4 Jul 2026
   (commit d925592) after causing deployment confusion -- see
   pending-work.md 'Self-Enrolment endpoint hardening' for history.
   Do not re-add without also updating the prototype payload to send it.

   Note on IP rate limiting: Apps Script web apps do not expose the
   client IP address, so per-IP limiting is not achievable in pure
   Apps Script. The global hourly cap + per-email dedup is the
   practical ceiling without a Cloud Run or similar proxy layer.

   After editing this file, deploy a NEW version in the Apps Script
   editor (Deploy -> Manage deployments -> New version). The /exec URL
   stays the same; no client changes needed.
   ============================================================ */

/* Registry signup sender: never fall back to the script owner's address. */
function registrySignupSender_() {
  var aliases = GmailApp.getAliases();
  var preferred = ['hello@ecologicalregistry.org', 'hello@gardenerandson.com'];
  for (var i = 0; i < preferred.length; i++) {
    for (var j = 0; j < aliases.length; j++) {
      if (aliases[j].toLowerCase() === preferred[i]) return aliases[j];
    }
  }
  throw new Error('No approved Registry sending alias is configured.');
}
function checkRegistrySignupSender() {
  var sender = registrySignupSender_();
  console.log('Registry signup sender: ' + sender);
  return sender;
}
function sendRegistrySignupEmail_(message) {
  var sender = registrySignupSender_();
  return GmailApp.sendEmail(message.to, message.subject, message.body, {
    from: sender,
    replyTo: sender,
    name: 'Ecological Registry'
  });
}

var NOTIFY_EMAIL     = 'hello@lundbech.me';
var RATE_GLOBAL_MAX  = 20;   // default max enrolments per hour (all users)
var RATE_NEWSLETTER_MAX = 500;
var RATE_NEWSLETTER_UNTIL = Date.parse('2026-10-09T00:00:00+11:00');
function enrolmentGlobalMax() {
  return Date.now() < RATE_NEWSLETTER_UNTIL ? RATE_NEWSLETTER_MAX : RATE_GLOBAL_MAX;
}
var CLAIM_RATE_MAX   = 40;   // max claims per hour (all users)
var CLAIM_EMAIL_MAX  = 10;   // max claims per email per hour
var RATE_CACHE_TTL   = 3600; // cache entry lifetime in seconds (1 hour)
var TOKEN_EXPIRY_MS  = 30 * 60 * 1000; // magic link lifetime: 30 minutes
var BASE_URL         = 'https://ecologicalregistry.org/gardens/';

var CLAIM_TOKEN_HEADERS = ['token', 'garden_id', 'email', 'created_at', 'expires_at', 'used'];

/* ---- Health check + steward verification ---- */
function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};

  if (params.action === 'get_private_garden_details') return handleGetPrivateGardenDetails(params);

  if (params.action === 'verify_steward')    return handleVerifySteward(params);
  if (params.action === 'request_claim')     return handleRequestClaim(params);
  if (params.action === 'verify_claim')      return handleVerifyClaimToken(params);
  if (params.action === 'get_log_visibility')  return handleGetLogVisibility(params);
  if (params.action === 'set_log_visibility')  return handleSetLogVisibility(params);
  if (params.action === 'get_steward_data')    return handleGetStewardData(params);
  if (params.action === 'add_field_note')      return handleAddFieldNote(params);
  if (params.action === 'add_species')         return handleAddSpecies(params);
  if (params.action === 'suggest_garden_link') return handleSuggestGardenLink(params);
  if (params.action === 'order_sign') return handleOrderSign(params);
  if (params.action === 'owner_consent') return handleOwnerConsent(params);
  if (params.action === 'save_garden_coords')    return handleSaveGardenCoords(params);
  if (params.action === 'get_all_coords')        return handleGetAllCoords(params);
  if (params.action === 'get_garden_admin_data') return handleGetGardenAdminData(params);
  if (params.action === 'get_garden_record')     return handleGetGardenRecord(params);
  if (params.action === 'get_precise_map')       return handleGetPreciseMap(params);
  if (params.action === 'set_published_id')       return handleSetPublishedId(params);
  if (params.action === 'plants_view')            return handlePlantsView(params);        // Plants.gs
  if (params.action === 'plants_export_edits')    return handlePlantsExportEdits(params); // Plants.gs

  return jsonResp({status: 'Self-Enrolment endpoint is live', signup_context_schema: '1', timestamp: new Date().toISOString(), enrolment_global_limit: enrolmentGlobalMax(), newsletter_limit_until: new Date(RATE_NEWSLETTER_UNTIL).toISOString()});
}

/*
 * Checks whether an email has a claim record for a garden.
 * Used by reg-identity.js to re-link a steward on a new device.
 * Returns {ok:true} if found, {ok:false, error:...} otherwise.
 * Deliberately returns no data beyond ok/not-ok to avoid enumeration.
 */
function handleVerifySteward(params) {
  var email    = safeStr((params.email     || '').toLowerCase().trim(), 254);
  var gardenId = safeStr((params.garden_id || '').trim(), 40);

  if (!email || !gardenId) {
    return jsonResp({ok: false, error: 'email and garden_id are required.'});
  }

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var claims = ss.getSheetByName('Claims');

  if (!claims || claims.getLastRow() <= 1) {
    return jsonResp({ok: false, error: 'No claim found for this email on this garden.'});
  }

  var data    = claims.getRange(2, 1, claims.getLastRow() - 1, claims.getLastColumn()).getValues();
  var iGarden = CLAIM_HEADERS.indexOf('garden_id');
  var iEmail  = CLAIM_HEADERS.indexOf('steward_email');

  for (var i = 0; i < data.length; i++) {
    if (String(data[i][iGarden]).toLowerCase() === gardenId.toLowerCase() &&
        String(data[i][iEmail]).toLowerCase()  === email) {
      return jsonResp({ok: true});
    }
  }

  return jsonResp({ok: false, error: 'No claim found for this email on this garden.'});
}

/*
 * Returns true if email is on record as a steward for gardenId.
 * Checks three sources in order:
 *   1. 'Steward Emails' sheet — manually managed by G&S for verified gardens
 *      Columns: garden_id | steward_email | notes
 *   2. 'Submissions' sheet — self-enrolled gardens that have been published
 *      Column D = steward_email, Column Z = published_garden_id
 *   3. 'Claims' sheet — existing opportunity claims
 */
function isKnownSteward(email, gardenId) {
  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var eLower = email.toLowerCase().trim();
  var gLower = gardenId.toLowerCase().trim();

  // 1. Steward Emails sheet
  var stewardSheet = ss.getSheetByName('Steward Emails');
  if (stewardSheet && stewardSheet.getLastRow() > 1) {
    var sd = stewardSheet.getRange(2, 1, stewardSheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < sd.length; i++) {
      if (String(sd[i][0]).toLowerCase() === gLower &&
          String(sd[i][1]).toLowerCase() === eLower) return true;
    }
  }

  // 2. Submissions sheet — published gardens only (col Z = published_garden_id)
  var subSheet = ss.getSheetByName('Submissions');
  if (subSheet && subSheet.getLastRow() > 1) {
    var subData = subSheet.getRange(2, 1, subSheet.getLastRow() - 1, 26).getValues();
    for (var j = 0; j < subData.length; j++) {
      if (String(subData[j][25]).toLowerCase() === gLower &&
          String(subData[j][3]).toLowerCase()  === eLower) return true;
    }
  }

  // 3. Claims sheet
  var claimsSheet = ss.getSheetByName('Claims');
  if (claimsSheet && claimsSheet.getLastRow() > 1) {
    var cd = claimsSheet.getRange(2, 1, claimsSheet.getLastRow() - 1, claimsSheet.getLastColumn()).getValues();
    var iG = CLAIM_HEADERS.indexOf('garden_id');
    var iE = CLAIM_HEADERS.indexOf('steward_email');
    for (var k = 0; k < cd.length; k++) {
      if (String(cd[k][iG]).toLowerCase() === gLower &&
          String(cd[k][iE]).toLowerCase() === eLower) return true;
    }
  }

  return false;
}

/* Generates a cryptographically adequate random token (32 chars, url-safe). */
function generateToken() {
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  var token = '';
  for (var i = 0; i < 32; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

/*
 * request_claim — called via GET ?action=request_claim&email=...&garden_id=...&garden_slug=...
 *
 * Checks whether the email is on record for the garden. If yes, generates a
 * short-lived magic-link token and emails it. Always returns the same success
 * message regardless of whether the email was found (prevents enumeration).
 */
function handleRequestClaim(params) {
  var email      = safeStr((params.email       || '').toLowerCase().trim(), 254);
  var gardenId   = safeStr((params.garden_id   || '').trim(), 40);
  var gardenSlug = safeStr((params.garden_slug || '').trim(), 80);

  if (!email || !gardenId) {
    return jsonResp({ok: false, error: 'email and garden_id are required.'});
  }

  // Rate-limit: max 3 token requests per email per hour
  var cache    = CacheService.getScriptCache();
  var rlKey    = 'claim_req_' + hourBucket() + '_' + email;
  var rlCount  = parseInt(cache.get(rlKey) || '0', 10);
  if (rlCount >= 3) {
    return jsonResp({ok: true, message: 'If your email is on record for this garden, we have sent you a magic link. Check your inbox — it expires in 30 minutes.'});
  }
  cache.put(rlKey, String(rlCount + 1), RATE_CACHE_TTL);

  var SAFE_MSG = 'If your email is on record for this garden, we have sent you a magic link. Check your inbox — it expires in 30 minutes.';

  if (!isKnownSteward(email, gardenId)) {
    return jsonResp({ok: true, message: SAFE_MSG});
  }

  // Generate and store token
  var token      = generateToken();
  var now        = new Date();
  var expiresAt  = new Date(now.getTime() + TOKEN_EXPIRY_MS);
  var ss         = SpreadsheetApp.getActiveSpreadsheet();
  var tokenSheet = ss.getSheetByName('Claim Tokens');
  if (!tokenSheet) {
    tokenSheet = ss.insertSheet('Claim Tokens');
    tokenSheet.appendRow(CLAIM_TOKEN_HEADERS);
  } else if (tokenSheet.getLastRow() === 0) {
    tokenSheet.appendRow(CLAIM_TOKEN_HEADERS);
  }
  tokenSheet.appendRow([token, gardenId, email, now.toISOString(), expiresAt.toISOString(), false]);

  // Build and send magic link
  var link = BASE_URL + _neutralGardenSlug(gardenId) + '/?claim=' + token;
  try {
    MailApp.sendEmail({
      to:      email,
      subject: 'Claim your garden profile — Ecological Registry',
      body: [
        'Click the link below to claim your garden profile on the Ecological Registry.',
        '',
        link,
        '',
        'This link expires in 30 minutes and can only be used once.',
        'If you did not request this, you can ignore this email.',
        '',
        'Ecological Registry',
        'ecologicalregistry.org'
      ].join('\n')
    });
  } catch (mailErr) {
    try {
      var dbg = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
      dbg.appendRow([new Date().toISOString(), 'claim token email', mailErr.message]);
    } catch (e2) {}
  }

  return jsonResp({ok: true, message: SAFE_MSG});
}

/*
 * verify_claim — called via GET ?action=verify_claim&token=...&garden_id=...
 *
 * Validates the token. If valid, marks it used and returns {ok:true, email:...}
 * so the client can call markSteward(gardenId, email).
 */
function handleVerifyClaimToken(params) {
  var token    = safeStr((params.token     || '').trim(), 64);
  var gardenId = safeStr((params.garden_id || '').trim(), 40);

  if (!token || !gardenId) {
    return jsonResp({ok: false, error: 'token and garden_id are required.'});
  }

  var ss         = SpreadsheetApp.getActiveSpreadsheet();
  var tokenSheet = ss.getSheetByName('Claim Tokens');

  if (!tokenSheet || tokenSheet.getLastRow() <= 1) {
    return jsonResp({ok: false, error: 'Invalid or expired link.'});
  }

  var data     = tokenSheet.getRange(2, 1, tokenSheet.getLastRow() - 1, CLAIM_TOKEN_HEADERS.length).getValues();
  var iToken   = CLAIM_TOKEN_HEADERS.indexOf('token');
  var iGarden  = CLAIM_TOKEN_HEADERS.indexOf('garden_id');
  var iEmail   = CLAIM_TOKEN_HEADERS.indexOf('email');
  var iExpires = CLAIM_TOKEN_HEADERS.indexOf('expires_at');
  var iUsed    = CLAIM_TOKEN_HEADERS.indexOf('used');

  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    if (String(row[iToken]) !== token) continue;

    if (String(row[iGarden]).toLowerCase() !== gardenId.toLowerCase()) {
      return jsonResp({ok: false, error: 'Invalid or expired link.'});
    }
    if (row[iUsed] === true || String(row[iUsed]).toLowerCase() === 'true') {
      return jsonResp({ok: false, error: 'This link has already been used. Request a new one from your garden profile.'});
    }
    var expires = new Date(String(row[iExpires]));
    if (isNaN(expires.getTime()) || new Date() > expires) {
      return jsonResp({ok: false, error: 'This link has expired. Request a new one from your garden profile.'});
    }

    // Valid — mark used (sheet row = i + 2, column = iUsed + 1, both 1-indexed)
    tokenSheet.getRange(i + 2, iUsed + 1).setValue(true);

    // Issue a persistent steward session token so the client can later request
    // gated data (precise map coords) without re-doing the magic-link flow.
    var session = _issueStewardSession(gardenId, String(row[iEmail]), ss);
    return jsonResp({ok: true, email: String(row[iEmail]), session_token: session});
  }

  return jsonResp({ok: false, error: 'Invalid or expired link.'});
}

/* ---- Steward sessions + gated precise-map ---------------------------------
 * Precise garden coordinates are private and never reach the public repo or the
 * public get_garden_record response. A verified steward gets a long-lived session
 * token (issued at magic-link verify) which the profile exchanges here for the
 * precise coords of their own garden — so the accurate network map is drawn only
 * for the authenticated owner, in the browser, live.
 */
var STEWARD_SESSION_SHEET = 'Steward Sessions';
var STEWARD_SESSION_HEADERS = ['garden_id', 'email', 'session_token', 'issued_at'];
var STEWARD_SESSION_DAYS = 180;

function _issueStewardSession(gardenId, email, ss) {
  var sheet = ss.getSheetByName(STEWARD_SESSION_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(STEWARD_SESSION_SHEET);
    sheet.appendRow(STEWARD_SESSION_HEADERS);
    sheet.setFrozenRows(1);
  }
  var token = generateToken() + generateToken();  // 64 chars
  sheet.appendRow([gardenId, String(email || '').toLowerCase(), token, new Date().toISOString()]);
  return token;
}

function _validStewardSession(gardenId, sessionToken, ss) {
  var sheet = ss.getSheetByName(STEWARD_SESSION_SHEET);
  if (!sheet || sheet.getLastRow() <= 1) return false;
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  var cutoff = new Date(Date.now() - STEWARD_SESSION_DAYS * 86400000);
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]).toLowerCase() === gardenId.toLowerCase() &&
        String(data[i][2]) === sessionToken) {
      var issued = new Date(String(data[i][3]));
      if (!isNaN(issued.getTime()) && issued > cutoff) return true;
    }
  }
  return false;
}

/* Load a stored record blob (with its precise coords) from the Records sheet. */
function _recordBlob(gardenId, ss) {
  var sh = ss.getSheetByName('Records');
  if (!sh) return null;
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++)
    if (String(data[i][0]).trim() === gardenId) {
      try { return JSON.parse(data[i][2]); } catch (e) { return null; }
    }
  return null;
}

/* get_precise_map — precise garden + park + neighbour coords, steward-gated. */
function handleGetPreciseMap(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var token    = safeStr((params.session_token || '').trim(), 160);
  var admin    = safeStr((params.admin_token || '').trim(), 160);
  if (!gardenId) return jsonResp({ok: false, error: 'garden_id required'});

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  var isAdmin = stored && admin === stored;
  if (!isAdmin && !_validStewardSession(gardenId, token, ss)) {
    return jsonResp({ok: false, error: 'Not authorised'});
  }

  var rec = _recordBlob(gardenId, ss);
  if (!rec) return jsonResp({ok: false, error: 'Not found'});
  var c = rec.connectivity || {};

  var out = {
    lat: c.lat != null ? c.lat : c.display_lat,
    lng: c.lng != null ? c.lng : c.display_lng,
    park_name: c.park_name || null,
    park_lat: c.park_lat != null ? c.park_lat : null,
    park_lng: c.park_lng != null ? c.park_lng : null,
    neighbours: []
  };
  var adj = c.adjacent_registered_gardens || [];
  for (var i = 0; i < adj.length; i++) {
    var nid = adj[i].garden_id || adj[i].id;
    var nrec = nid ? _recordBlob(nid, ss) : null;
    var nc = (nrec && nrec.connectivity) || {};
    out.neighbours.push({
      garden_id: nid, name: adj[i].name || nid,
      lat: nc.lat != null ? nc.lat : nc.display_lat,
      lng: nc.lng != null ? nc.lng : nc.display_lng,
      verified: adj[i].verified === true, source: adj[i].source || null
    });
  }

  // Canopy garden-extent geometry is precise property boundary — also steward-only.
  var cx = (rec.canopy && rec.canopy.existing) || {};
  out.canopy_extent = cx.garden_extent_geojson || null;

  return jsonResp({ok: true, precise: out});
}

/* ---- Auth helper (run once from editor to grant MailApp scope) ---- */
function authorizeMail() {
  MailApp.sendEmail({
    to:      NOTIFY_EMAIL,
    subject: 'Auth test -- Self-Enrolment endpoint',
    body:    'If you received this, MailApp is now authorized.'
  });
}

/* ---- Router ---- */
function doPost(e) {
  var cache = CacheService.getScriptCache();

  try {
    var payload = JSON.parse(e.postData.contents);

    if (payload.submission_type === 'steward_admin') return handleStewardAdmin(payload); // StewardAdmin.gs

    if (payload.submission_type === 'upgrade_routing') return handleRouting(payload);

    if (payload.submission_type === 'designer_portal') return handleDesignerPortal(payload);

    if (payload.submission_type === 'field_record') return handleFieldRecord(payload); // FieldRecords.gs
    if (payload.submission_type === 'plant_studio') return handlePlantStudio(payload); // Plants.gs

    // Claims bypass enrolment rate limits -- route first.
    if (payload.submission_type === 'opportunity_claim') {
      return handleClaim(payload, cache);
    }

    if (payload.submission_type === 'voucher_email') {
      return handleVoucherEmail(payload);
    }

    if (payload.submission_type === 'save_garden_record') {
      return handleSaveGardenRecord(payload);
    }

    if (payload.submission_type === 'invite_neighbour') {
      return handleInviteNeighbour(payload);
    }

    return handleEnrolment(payload, cache);

  } catch (err) {
    return jsonResp({ok: false, error: 'Server error: ' + err.message});
  }
}

/* ---- Payload sanitisation ---- */

// Strips leading formula-injection characters from a string cell value.
function safeStr(v, maxLen) {
  var s = String(v == null ? '' : v).trim();
  if (s.length > (maxLen || 500)) s = s.slice(0, maxLen || 500);
  return /^[=+\-@|]/.test(s) ? ("'" + s) : s;
}

var KNOWN_TIERS = [
  'Foundation Garden', 'Habitat Garden', 'Ecological Garden',
  'Rich Habitat Garden', 'Ecosystem Garden', 'Urban Biodiversity Node'
];

/* ---- Campaign source ---- */
var PLANT_OFFER_LABEL = 'Find My EVC';
// Honour existing promises while using the current offer name in all emails.
var PLANT_OFFER_SOURCES = ['findmyevc', 'threeneatthings'];

// Normalises the ?src= tag carried by the signup form: lower case, a-z 0-9 _ - only.
function enrolmentSource_(v) {
  return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
}

/* ---- Enrolment handler ---- */
function handleEnrolment(payload, cache) {
  var bucket      = hourBucket();
  var globalKey   = 'global_' + bucket;
  var globalCount = parseInt(cache.get(globalKey) || '0', 10);

  if (globalCount >= enrolmentGlobalMax()) {
    return jsonResp({ok: false, error: 'Too many submissions -- try again in an hour.'});
  }

  var email = safeStr((payload.steward_email || '').toLowerCase(), 254);
  if (!email) {
    return jsonResp({ok: false, error: 'steward_email is required.'});
  }
  if (email) {
    var emailKey = 'email_' + bucket + '_' + email;
    if (cache.get(emailKey)) {
      return jsonResp({ok: false, error: 'A submission from this email was already received this hour.'});
    }
  }

  var name        = safeStr(payload.steward_name    || '', 120);
  var address     = safeStr(payload.garden_address  || '', 200);
  var suburb      = safeStr(payload.garden_suburb   || '', 120);
  var gardenName  = safeStr(payload.garden_name     || '', 120);
  var gardenLat   = safeStr(payload.garden_lat      || '', 20);
  var gardenLng   = safeStr(payload.garden_lng      || '', 20);
  var parkName    = safeStr(payload.park_name       || '', 120);
  var parkLat     = safeStr(payload.park_lat        || '', 20);
  var parkLng     = safeStr(payload.park_lng        || '', 20);
  var parkDistM   = safeStr(payload.park_distance_m || '', 10);
  if (!name)    return jsonResp({ok: false, error: 'steward_name is required.'});
  if (!address) return jsonResp({ok: false, error: 'garden_address is required.'});

  // Designer-attested enrolment: a designer or builder adds a garden they made.
  // steward_* is the garden's owner; the owner must confirm before anything is
  // published (owner_consent), so the steward consents (T..W) start false.
  var isDesigner = payload.enroller_role === 'designer';
  var designer = null;
  if (isDesigner) {
    designer = {
      practice: safeStr(payload.designer_practice || '', 120),
      name:     safeStr(payload.designer_name || '', 120),
      email:    safeStr((payload.designer_email || '').toLowerCase(), 254),
      slug:     /^[a-z0-9-]{2,60}$/.test(String(payload.designer_slug || '')) ? payload.designer_slug : '',
      attested: (Array.isArray(payload.designer_attested) ? payload.designer_attested : [])
                  .filter(function (a) { return ['design', 'planting', 'construction'].indexOf(a) !== -1; }),
      completed: /^\d{4}-\d{2}$/.test(String(payload.works_completed || '')) ? payload.works_completed : '',
      token:    Utilities.getUuid().replace(/-/g, '')
    };
    if (!designer.practice) return jsonResp({ok: false, error: 'Your practice name is required.'});
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(designer.email)) return jsonResp({ok: false, error: 'Your email is required.'});
    if (!designer.attested.length) return jsonResp({ok: false, error: 'Say what you designed, planted or built.'});
    if (designer.email === email) return jsonResp({ok: false, error: "Please give the garden owner's own email, so they can confirm."});
  }

  // Accept client score only if it is a reasonable integer in range; discard otherwise.
  var rawScore = parseInt(payload.provisional_score_total, 10);
  var score    = (isNaN(rawScore) || rawScore < 0 || rawScore > 100) ? 0 : rawScore;
  // Accept client tier only if it is one of the known tier strings.
  var tier     = (KNOWN_TIERS.indexOf(payload.provisional_tier) !== -1)
                 ? payload.provisional_tier : '';

  var submissionId = 'SUB-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5).toUpperCase();
  var submittedAt  = new Date().toISOString();

  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Submissions') || ss.getActiveSheet();

  // Additive column: existing A–AN positions remain unchanged.
  if (sheet.getMaxColumns() < 41) sheet.insertColumnsAfter(sheet.getMaxColumns(), 41 - sheet.getMaxColumns());
  var contextHeader = sheet.getRange(1, 41);
  if (!contextHeader.getValue()) contextHeader.setValue('ecological_context');
  // Additive column AP: campaign source from ?src= (e.g. threeneatthings).
  if (sheet.getMaxColumns() < 42) sheet.insertColumnsAfter(sheet.getMaxColumns(), 42 - sheet.getMaxColumns());
  var srcHeader = sheet.getRange(1, 42);
  if (!srcHeader.getValue()) srcHeader.setValue('enrol_src');
  var enrolSrc   = enrolmentSource_(payload.enrol_src);
  // Additive AQ/AR: planting stage (docs/establishment-and-measurement.md).
  if (sheet.getMaxColumns() < 44) sheet.insertColumnsAfter(sheet.getMaxColumns(), 44 - sheet.getMaxColumns());
  if (!sheet.getRange(1, 43).getValue()) sheet.getRange(1, 43).setValue('planting_stage');
  if (!sheet.getRange(1, 44).getValue()) sheet.getRange(1, 44).setValue('planted_month');
  var plantingStage = ['newly_planted', 'established', 'mixed'].indexOf(payload.planting_stage) !== -1 ? payload.planting_stage : '';
  var plantedMonth  = /^\d{4}-\d{2}$/.test(String(payload.planted_month || '')) ? payload.planted_month : '';
  var plantOffer = PLANT_OFFER_SOURCES.indexOf(enrolSrc) !== -1;

  sheet.appendRow([
    submittedAt,                                   // A  timestamp
    submissionId,                                  // B  submission_id
    name,                                          // C  steward_name
    email,                                         // D  steward_email
    address,                                       // E  garden_address
    parseInt(payload.bio_q1_indigenous_species,  10) || 0,  // F  bio_q1_indigenous_species
    parseInt(payload.bio_q2_indigenous_dominant, 10) || 0,  // G  bio_q2_indigenous_dominant
    parseInt(payload.bio_q3_layers,              10) || 0,  // H  bio_q3_layers
    parseInt(payload.bio_q4_canopy,              10) || 0,  // I  bio_q4_canopy
    parseInt(payload.soil_q1_condition,          10) || 0,  // J  soil_q1_condition
    parseInt(payload.soil_q2_water,              10) || 0,  // K  soil_q2_water
    parseInt(payload.soil_q3_features,           10) || 0,  // L  soil_q3_features
    parseInt(payload.habitat_q1_zones,           10) || 0,  // M  habitat_q1_zones
    parseInt(payload.habitat_q2_features,        10) || 0,  // N  habitat_q2_features
    parseInt(payload.habitat_q3_wildlife,        10) || 0,  // O  habitat_q3_wildlife
    parseInt(payload.conn_q1_park,               10) || 0,  // P  conn_q1_park
    parseInt(payload.evidence_q1_records,        10) || 0,  // Q  evidence_q1_records
    score,                                         // R  provisional_score_total
    tier,                                          // S  provisional_tier
    isDesigner ? false : payload.consent_record,                        // T  consent_record (boolean)
    isDesigner ? false : payload.consent_public_score,                  // U  consent_public_score (boolean)
    isDesigner ? false : payload.consent_contact_about_visit,           // V  consent_contact_about_visit (boolean)
    isDesigner ? false : payload.consent_aggregate_stats,               // W  consent_aggregate_stats (boolean)
    'pending',                                     // X  review_status
    '',                                            // Y  review_notes
    '',                                            // Z  published_garden_id
    safeStr(payload.evc_code      || '', 50),      // AA evc_code
    safeStr(payload.evc_name      || '', 120),     // AB evc_name
    safeStr(payload.garden_country || '', 80),     // AC garden_country
    safeStr(payload.garden_region  || '', 80),     // AD garden_region
    gardenName,                                    // AE garden_name
    suburb,                                        // AF garden_suburb
    gardenLat,                                     // AG garden_lat
    gardenLng,                                     // AH garden_lng
    parkName,                                      // AI park_name
    parkLat,                                       // AJ park_lat
    parkLng,                                       // AK park_lng
    parkDistM,                                     // AL park_distance_m
    parseInt(payload.area_sqm, 10) || '',          // AM area_sqm
    parseFloat(payload.effective_ecological_area_ha) || '', // AN effective_ecological_area_ha
    enrolmentContextJson_(payload.ecological_context),   // AO ecological_context (no coordinates)
    enrolSrc                                       // AP enrol_src
  ]);
  // AQ/AR written by position, so this works whatever the row length above.
  sheet.getRange(sheet.getLastRow(), 43, 1, 2).setValues([[plantingStage, plantedMonth]]);

  // Additive AS/AT: steward evidence photos, held privately in Drive (never shared).
  // Saved after the row so a Drive failure can never lose the enrolment itself.
  var photoRow = sheet.getLastRow();
  if (sheet.getMaxColumns() < 46) sheet.insertColumnsAfter(sheet.getMaxColumns(), 46 - sheet.getMaxColumns());
  if (!sheet.getRange(1, 45).getValue()) sheet.getRange(1, 45).setValue('photo_count');
  if (!sheet.getRange(1, 46).getValue()) sheet.getRange(1, 46).setValue('photo_folder');
  var photoResult = saveEnrolmentPhotos_(payload.photos, submissionId, gardenName || address);
  sheet.getRange(photoRow, 45, 1, 2).setValues([[photoResult.count, photoResult.folderUrl]]);

  // Additive AU..BC: designer attestation and owner consent.
  if (sheet.getMaxColumns() < DESIGNER_COLS_END) sheet.insertColumnsAfter(sheet.getMaxColumns(), DESIGNER_COLS_END - sheet.getMaxColumns());
  DESIGNER_HEADERS.forEach(function (h, i) {
    if (!sheet.getRange(1, DESIGNER_COL0 + i).getValue()) sheet.getRange(1, DESIGNER_COL0 + i).setValue(h);
  });
  if (isDesigner) {
    sheet.getRange(photoRow, DESIGNER_COL0, 1, DESIGNER_HEADERS.length).setValues([[
      'designer', designer.practice, designer.slug, designer.name, designer.email,
      designer.attested.join(','), designer.completed, 'requested', '', designer.token
    ]]);
  } else {
    sheet.getRange(photoRow, DESIGNER_COL0).setValue('steward');
  }

  cache.put(globalKey, String(globalCount + 1), RATE_CACHE_TTL);
  if (email) {
    cache.put('email_' + bucket + '_' + email, '1', RATE_CACHE_TTL);
  }

  // Notification to Tyson
  try {
    var sheetUrl    = ss.getUrl();
    var notifyBody  = (plantOffer ? [
      PLANT_OFFER_LABEL.toUpperCase() + ' OFFER: six free indigenous plants promised.',
      'Email them to arrange collection from Auburn Road.',
      ''
    ] : []).concat([
      'New self-enrolment submission',
      '',
      'Steward name:    ' + name,
      'Steward email:   ' + email,
      'Garden address:  ' + address,
      'Garden name:     ' + (gardenName || '(not provided)'),
      'Suburb:          ' + (suburb || '(not provided)'),
      'Coordinates:     ' + (gardenLat && gardenLng ? gardenLat + ', ' + gardenLng : '(not resolved)'),
      'EVC:             ' + (safeStr(payload.evc_code || '', 50) || '(not resolved)') + ' ' + (safeStr(payload.evc_name || '', 120) || ''),
      'Garden area:     ' + (payload.area_sqm ? payload.area_sqm + ' m²' : '(not provided)'),
      'Nearest park:    ' + (parkName || '(not resolved)') + (parkDistM ? ' · ' + parkDistM + 'm' : ''),
      'Score:           ' + score + '/100',
      'Tier:            ' + tier,
      'Source:          ' + (enrolSrc || '(direct)'),
      'Added by:        ' + (isDesigner ? 'DESIGNER ' + designer.practice + ' (' + designer.name + ', ' + designer.email + '), attests ' +
                            designer.attested.join(', ') + (designer.completed ? ', completed ' + designer.completed : '') +
                            '. Owner consent requested; do not publish until given.' : 'steward'),
      'Photos:          ' + (photoResult.count ? photoResult.count + ' (private) ' + photoResult.folderUrl : 'none') +
                            (photoResult.rejected ? ' · ' + photoResult.rejected + ' rejected' : ''),
      'Submission ID:   ' + submissionId,
      'Submitted:       ' + submittedAt,
      '',
      'Review at: ' + sheetUrl
    ]).join('\n');
    sendRegistrySignupEmail_({
      to:      NOTIFY_EMAIL,
      subject: (plantOffer ? '6 FREE PLANTS (' + PLANT_OFFER_LABEL + ') - ' : '') + 'New self-enrolment: ' + tier + ' - ' + score + '/100',
      body:    notifyBody
    });
  } catch (mailErr) {
    try {
      var dbg = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
      dbg.appendRow([new Date().toISOString(), 'enrolment notification email', mailErr.message]);
    } catch (e2) {}
  }

  if (isDesigner) {
    sendDesignerEnrolmentEmails_(ss, submissionId, designer, name, email, gardenName || suburb || 'the garden', score);
    return jsonResp({ok: true, designer: true});
  }

  // Confirmation to steward
  if (email) {
    try {
      var stewardBody = [
        'Thank you for registering your garden with the Ecological Registry.',
        '',
        'We have received your submission and your provisional ecological score is ' + score + '/100 -- tier: ' + tier + '.',
        ''
      ].concat(plantOffer ? [
        'With the ' + PLANT_OFFER_LABEL + ' offer, six free indigenous plants are set aside for you. We will email you in the next few days with the six we have chosen for your garden and a time to collect them from our studio at 140 Auburn Road, Hawthorn.',
        ''
      ] : []).concat([
        'View your provisional garden profile:',
        'https://ecologicalregistry.org/provisional.html?id=' + encodeURIComponent(submissionId),
        '',
        'Your garden will appear on the public registry as a provisional entry within 48 hours. Provisional means your score is self-reported. We verify gardens from photographs, which is what turns a provisional score into a verified one.',
        ''
      ]).concat(photoResult.count ? [
        'Thank you for the ' + photoResult.count + (photoResult.count === 1 ? ' photograph' : ' photographs') + '. They are held privately and are never published without your permission. We will review them and let you know where your garden sits.',
        ''
      ] : [
        'To have your garden verified, simply reply to this email with a few photographs: some wider views of each part of the garden, closer shots of the planting, and any habitat such as logs, rocks, water or nest boxes. They are held privately and are never published without your permission.',
        ''
      ]).concat([
        'Your submission ID is: ' + submissionId,
        '',
        'If you would like to update or withdraw your registration at any time, just reply to this email.',
        '',
        'Warmly,',
        'Tyson Lundbech',
        'Gardener and Son',
        'Ecological Registry',
        'ecologicalregistry.org'
      ]).join('\n');
      sendRegistrySignupEmail_({
        to:      email,
        subject: 'Your garden registration was received -- Ecological Registry',
        body:    stewardBody
      });
    } catch (mailErr) {
      try {
        var dbg2 = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
        dbg2.appendRow([new Date().toISOString(), 'enrolment steward email', mailErr.message]);
      } catch (e2) {}
    }
  }

  return jsonResp({ok: true});
}

/* ---- Claim photo storage ---- */

var CLAIM_PHOTO_FOLDER = 'Ecological Registry — Claim Photos';

/*
 * Decodes a canvas data URL (data:image/jpeg;base64,...) and saves it
 * to a Drive folder. Returns the view URL, or '' on any failure.
 * Only accepts data:image/* URLs — rejects anything else before touching Drive.
 */
function saveClaimPhoto(dataUrl, gardenId, oppId) {
  try {
    if (!dataUrl || dataUrl.indexOf('data:image/') !== 0) return '';
    var comma = dataUrl.indexOf(',');
    if (comma === -1) return '';
    var base64 = dataUrl.slice(comma + 1);
    var blob = Utilities.newBlob(
      Utilities.base64Decode(base64),
      'image/jpeg',
      safeStr(gardenId, 40) + '_' + safeStr(oppId, 60) + '_' + Date.now() + '.jpg'
    );
    var folders = DriveApp.getFoldersByName(CLAIM_PHOTO_FOLDER);
    var folder  = folders.hasNext() ? folders.next() : DriveApp.createFolder(CLAIM_PHOTO_FOLDER);
    var file    = folder.createFile(blob);
    // Studio intake reads the file as the trigger owner. Public access needs a separate review.
    if (oppId !== 'field_notes') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return file.getUrl();
  } catch (e) {
    return '';
  }
}

/* ---- Enrolment photo storage ---- */

var ENROL_PHOTO_FOLDER = 'Ecological Registry — Enrolment Photos (private)';
var ENROL_PHOTO_MAX = 6;
var ENROL_PHOTO_MAX_BYTES = 4 * 1024 * 1024;   // per photo, after decoding

/*
 * Saves steward evidence photos sent with an enrolment into a private Drive
 * folder named for the submission. Files keep Drive's default (owner-only)
 * sharing: unlike claim photos, these are never link-shared.
 * Accepts only JPEG/PNG/WebP data URLs (the form sends resized JPEG).
 * Never throws: returns {count, folderUrl, rejected}.
 */
function saveEnrolmentPhotos_(photos, submissionId, label) {
  var result = {count: 0, folderUrl: '', rejected: 0};
  if (!photos || !photos.length) return result;
  try {
    var list = [].concat(photos);
    if (list.length > ENROL_PHOTO_MAX) { result.rejected += list.length - ENROL_PHOTO_MAX; list = list.slice(0, ENROL_PHOTO_MAX); }
    var roots = DriveApp.getFoldersByName(ENROL_PHOTO_FOLDER);
    var root  = roots.hasNext() ? roots.next() : DriveApp.createFolder(ENROL_PHOTO_FOLDER);
    var folder = null;
    for (var i = 0; i < list.length; i++) {
      var dataUrl = String((list[i] && list[i].data) || '');
      var m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(dataUrl);
      if (!m) { result.rejected++; continue; }
      var bytes = Utilities.base64Decode(m[2]);
      if (!bytes.length || bytes.length > ENROL_PHOTO_MAX_BYTES) { result.rejected++; continue; }
      if (!folder) {
        folder = root.createFolder(submissionId + ' — ' + String(label || '').replace(/[\/\\]/g, ' ').slice(0, 60));
        result.folderUrl = folder.getUrl();
      }
      var ext = m[1] === 'jpeg' ? 'jpg' : m[1];
      var name = submissionId + '_' + ('0' + (i + 1)).slice(-2) + '.' + ext;
      folder.createFile(Utilities.newBlob(bytes, 'image/' + m[1], name));
      result.count++;
    }
  } catch (err) {
    try {
      var dbg = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Debug log');
      if (dbg) dbg.appendRow([new Date().toISOString(), 'enrolment photos ' + submissionId, err.message]);
    } catch (e2) {}
  }
  return result;
}

/* ---- Claim handler ---- */

var CLAIM_HEADERS = [
  'timestamp', 'garden_id', 'garden_name', 'opportunity_id',
  'opportunity_action', 'opportunity_points', 'steward_name',
  'steward_email', 'note', 'claimed_at', 'review_status', 'photo_url'
];

function handleClaim(payload, cache) {
  if (safeStr(payload.opportunity_id, 60) !== 'field_notes') return _saveOpportunityClaim(payload, cache);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return jsonResp({ok:false, error:'Please try sending this note again.'});
  try {
    return _saveOpportunityClaim(payload, cache);
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function _saveOpportunityClaim(payload, cache) {
  var bucket   = hourBucket();
  var email    = safeStr((payload.steward_email  || '').toLowerCase(), 254);
  var gardenId = safeStr((payload.garden_id      || '').trim(), 40);
  var oppId    = safeStr((payload.opportunity_id || '').trim(), 60);

  if (!gardenId || !oppId) {
    return jsonResp({ok: false, error: 'garden_id and opportunity_id are required.'});
  }

  // Global claim rate limit
  var cGlobalKey   = 'claim_global_' + bucket;
  var cGlobalCount = parseInt(cache.get(cGlobalKey) || '0', 10);
  if (cGlobalCount >= CLAIM_RATE_MAX) {
    return jsonResp({ok: false, error: 'Too many claims -- try again in an hour.'});
  }

  // Per-email claim rate limit
  var cEmailCount = 0;
  if (email) {
    var cEmailKey = 'claim_email_' + bucket + '_' + email;
    cEmailCount   = parseInt(cache.get(cEmailKey) || '0', 10);
    if (cEmailCount >= CLAIM_EMAIL_MAX) {
      return jsonResp({ok: false, error: 'Too many claims from this email -- try again in an hour.'});
    }
  }

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var field = oppId === 'field_notes';
  if (field) {
    var owner = _routingSteward(gardenId, String(payload.session_token || ''), ss);
    if (!owner || owner.toLowerCase().trim() !== email) {
      return jsonResp({ok:false, renew_session:true, error:'Sign in to this garden again before adding a field note.'});
    }
    var body = String(payload.note || '').trim();
    if (!body || body.length > 500 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(payload.claimed_at) ||
        !isFinite(Date.parse(payload.claimed_at))) {
      return jsonResp({ok:false, error:'Add a field note of up to 500 characters and try again.'});
    }
  }
  var claims = ss.getSheetByName('Claims');

  // Create sheet with headers on first use; backfill photo_url header if missing
  if (!claims) {
    claims = ss.insertSheet('Claims');
    claims.appendRow(CLAIM_HEADERS);
  } else if (claims.getLastRow() === 0) {
    claims.appendRow(CLAIM_HEADERS);
  } else if (claims.getLastColumn() < CLAIM_HEADERS.length) {
    claims.getRange(1, CLAIM_HEADERS.length).setValue('photo_url');
  }

  // Sheet dedup: same garden + opportunity + steward with review_status = 'pending'
  var lastRow = claims.getLastRow();
  if (lastRow > 1) {
    var data      = claims.getRange(2, 1, lastRow - 1, claims.getLastColumn()).getValues();
    var iGarden   = CLAIM_HEADERS.indexOf('garden_id');
    var iOpp      = CLAIM_HEADERS.indexOf('opportunity_id');
    var iEmail    = CLAIM_HEADERS.indexOf('steward_email');
    var iStatus   = CLAIM_HEADERS.indexOf('review_status');
    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      if (String(row[iGarden]).toLowerCase() === gardenId.toLowerCase() &&
          String(row[iOpp]).toLowerCase()    === oppId.toLowerCase()    &&
          String(row[iEmail]).toLowerCase()  === email                  &&
          (field || String(row[iStatus]).toLowerCase() === 'pending')) {
        // Each intentional note has a fresh claimed_at. A retry keeps the original timestamp.
        if (field) {
          var sent = row[CLAIM_HEADERS.indexOf('claimed_at')];
          if (new Date(sent).getTime() !== Date.parse(payload.claimed_at)) continue;
          return jsonResp({ok:true, repeated:true});
        }
        return jsonResp({ok: false, error: 'This claim is already pending review.'});
      }
    }
  }

  var now = new Date().toISOString();

  // Save photo to Drive before writing the row (non-fatal — empty string if it fails)
  var photoUrl = '';
  if (payload.photo_base64 && String(payload.photo_base64).indexOf('data:image/') === 0) {
    photoUrl = saveClaimPhoto(payload.photo_base64, gardenId, oppId);
  }

  if (field && payload.photo_base64 && !photoUrl) {
    return jsonResp({ok:false,error:'The photograph could not be saved. Please try again.'});
  }
  claims.appendRow([
    now,                                              // timestamp
    safeStr(gardenId, 40),                            // garden_id
    safeStr(payload.garden_name       || '', 120),    // garden_name
    safeStr(oppId, 60),                               // opportunity_id
    safeStr(payload.opportunity_action || '', 200),   // opportunity_action
    parseInt(payload.opportunity_points, 10) || '',   // opportunity_points
    safeStr(payload.steward_name      || '', 120),    // steward_name
    email,                                            // steward_email (already safeStr'd)
    safeStr(payload.note              || '', 500),    // note
    payload.claimed_at        || now,                 // claimed_at
    'pending',                                        // review_status
    photoUrl                                          // photo_url (Drive view link or '')
  ]);

  // Increment rate-limit counters
  cache.put(cGlobalKey, String(cGlobalCount + 1), RATE_CACHE_TTL);
  if (email) {
    cache.put('claim_email_' + bucket + '_' + email, String(cEmailCount + 1), RATE_CACHE_TTL);
  }

  // Non-fatal notification
  try {
    MailApp.sendEmail({
      to:      NOTIFY_EMAIL,
      subject: 'Claim: ' + (payload.opportunity_action || oppId) + ' -- ' + (payload.garden_name || gardenId),
      body: [
        'New opportunity claim',
        '',
        'Garden:      ' + (payload.garden_name || gardenId) + ' (' + gardenId + ')',
        'Opportunity: ' + (payload.opportunity_action || oppId) + ' (' + oppId + ')',
        'Points:      ' + (payload.opportunity_points || '--'),
        'Steward:     ' + (payload.steward_name || '') + ' <' + email + '>',
        'Note:        ' + (payload.note || '--'),
        'Claimed at:  ' + (payload.claimed_at || now),
        'Photo:       ' + (photoUrl || 'none'),
        '',
        'Review in the Claims tab.'
      ].join('\n')
    });
  } catch (mailErr) {
    try {
      var dbg3 = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
      dbg3.appendRow([new Date().toISOString(), 'claim notification email', mailErr.message]);
    } catch (e2) {}
  }

  return jsonResp({ok: true});
}

/* ---- Voucher email log handler ---- */

var VOUCHER_EMAIL_HEADERS = [
  'timestamp', 'garden_id', 'garden_name', 'email', 'plants_selected', 'plant_list'
];

function handleVoucherEmail(payload) {
  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var sheet  = ss.getSheetByName('Voucher Emails');
  if (!sheet) {
    sheet = ss.insertSheet('Voucher Emails');
    sheet.appendRow(VOUCHER_EMAIL_HEADERS);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(VOUCHER_EMAIL_HEADERS);
  }

  var email      = safeStr((payload.email       || '').toLowerCase().trim(), 254);
  var gardenId   = safeStr((payload.garden_id   || '').trim(), 40);
  var gardenName = safeStr((payload.garden_name || '').trim(), 120);
  var plantList  = safeStr((payload.plant_list  || '').trim(), 2000);
  var plantCount = parseInt(payload.plants_selected, 10) || 0;

  if (!email) {
    return jsonResp({ok: false, error: 'email is required.'});
  }

  sheet.appendRow([
    new Date().toISOString(),
    gardenId,
    gardenName,
    email,
    plantCount,
    plantList
  ]);

  return jsonResp({ok: true});
}

/* ---- Utilities ---- */
/* ---- Steward-contributed species and field notes ---- */
var STEWARD_NOTES_SHEET    = 'Steward Notes';
var STEWARD_SPECIES_SHEET  = 'Steward Species';
var STEWARD_NOTES_HEADERS  = ['garden_id','title','date','type','notes','email','added_at'];
var STEWARD_SPECIES_HEADERS = ['garden_id','species','email','added_at'];

function handleGetStewardData(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  if (!gardenId) return jsonResp({ ok: false, error: 'garden_id required' });
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var notes = [];
  var ns = ss.getSheetByName(STEWARD_NOTES_SHEET);
  if (ns && ns.getLastRow() > 1) {
    var nd = ns.getRange(2, 1, ns.getLastRow() - 1, STEWARD_NOTES_HEADERS.length).getValues();
    for (var i = 0; i < nd.length; i++) {
      if (String(nd[i][0]).trim() === gardenId) {
        notes.push({ title: nd[i][1], date: nd[i][2], type: nd[i][3],
                     notes: nd[i][4], public: false, steward_added: true });
      }
    }
  }

  var species = [];
  var ss2 = ss.getSheetByName(STEWARD_SPECIES_SHEET);
  if (ss2 && ss2.getLastRow() > 1) {
    var sd = ss2.getRange(2, 1, ss2.getLastRow() - 1, 2).getValues();
    for (var j = 0; j < sd.length; j++) {
      if (String(sd[j][0]).trim() === gardenId) species.push(String(sd[j][1]).trim());
    }
  }

  return jsonResp({ ok: true, notes: notes, species: species });
}

function handleAddFieldNote(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var title    = safeStr((params.title  || '').trim(), 200);
  var date     = safeStr((params.date   || '').trim(), 50);
  var type     = safeStr((params.type   || 'Field Note').trim(), 50);
  var notes    = safeStr((params.notes  || '').trim(), 2000);
  var email    = safeStr((params.email  || '').toLowerCase().trim(), 254);
  if (!gardenId || !title || !notes) return jsonResp({ ok: false, error: 'garden_id, title and notes required' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STEWARD_NOTES_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(STEWARD_NOTES_SHEET);
    sheet.getRange(1, 1, 1, STEWARD_NOTES_HEADERS.length).setValues([STEWARD_NOTES_HEADERS]);
  }
  sheet.appendRow([gardenId, title, date, type, notes, email, new Date().toISOString()]);
  try { MailApp.sendEmail(NOTIFY_EMAIL, 'New field note — ' + gardenId,
    'Steward ' + email + ' added a field note to ' + gardenId + ':\n\n' + title + '\n\n' + notes); } catch(e) {}
  return jsonResp({ ok: true });
}

/* ---- Steward garden links (Instagram, iNaturalist) --------------------
 * A signed-in steward suggests the garden's Instagram handle (shown on the
 * profile once G&S approves it) or their iNaturalist username (private; used
 * only by scripts/inat_sightings.py to import their sightings). Requires a
 * valid steward session. Stored as pending in the Steward Links sheet.
 */
var STEWARD_LINKS_SHEET   = 'Steward Links';
var STEWARD_LINKS_HEADERS = ['garden_id', 'kind', 'value', 'email', 'status', 'submitted_at'];

function _normaliseGardenLink(kind, raw) {
  var v = String(raw || '').trim();
  if (kind === 'instagram') {
    v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[\/?#].*$/, '').replace(/^@/, '');
    return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : '';
  }
  if (kind === 'inaturalist') {
    v = v.replace(/^https?:\/\/(www\.)?inaturalist\.org\/people\//i, '').replace(/[\/?#].*$/, '').replace(/^@/, '');
    return /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : '';
  }
  return '';
}

function handleSuggestGardenLink(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var token    = safeStr((params.session_token || '').trim(), 160);
  var kind     = safeStr((params.kind || '').trim().toLowerCase(), 20);
  if (!gardenId || !token) return jsonResp({ ok: false, error: 'Sign in as steward first' });
  if (kind !== 'instagram' && kind !== 'inaturalist') return jsonResp({ ok: false, error: 'Unknown link type' });
  var value = _normaliseGardenLink(kind, params.value);
  if (!value) return jsonResp({ ok: false, error: kind === 'instagram'
      ? 'That does not look like an Instagram handle' : 'That does not look like an iNaturalist username' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var email = _routingSteward(gardenId, token, ss);
  if (!email) return jsonResp({ ok: false, error: 'Not authorised' });

  var sheet = ss.getSheetByName(STEWARD_LINKS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(STEWARD_LINKS_SHEET);
    sheet.getRange(1, 1, 1, STEWARD_LINKS_HEADERS.length).setValues([STEWARD_LINKS_HEADERS]);
    sheet.setFrozenRows(1);
  }
  sheet.appendRow([gardenId, kind, value, email, 'pending', new Date().toISOString()]);
  try {
    MailApp.sendEmail(NOTIFY_EMAIL, 'Steward link to check: ' + gardenId,
      'The steward of ' + gardenId + ' suggested a ' + kind + ' link: ' + value + '\n\n' +
      (kind === 'instagram'
        ? 'Check https://www.instagram.com/' + value + '/ then add links.instagram to the record.'
        : 'Private. Import sightings with: python3 scripts/inat_sightings.py ' + gardenId + ' --user=' + value + ' --check'));
  } catch (e) {}
  return jsonResp({ ok: true, value: value });
}

/* ---- Designer-attested enrolment ------------------------------------------
 * A designer or builder adds a garden they made. They attest to what they did
 * (design, planting, construction); that is provenance, not ecological
 * verification. The garden's owner is emailed a link to ecologicalregistry.org
 * /consent/ and must confirm before the record can be published.
 */
var DESIGNER_COL0 = 47;   // AU
var DESIGNER_HEADERS = ['enroller_role', 'designer_practice', 'designer_slug', 'designer_name', 'designer_email',
                        'designer_attested', 'works_completed', 'owner_consent', 'owner_consent_at', 'owner_consent_token'];
var DESIGNER_COLS_END = DESIGNER_COL0 + DESIGNER_HEADERS.length - 1;
var CONSENT_PAGE = 'https://ecologicalregistry.org/consent/';

function attestedPhrase_(list) {
  var words = { design: 'designed', planting: 'planted', construction: 'built' };
  var w = (list || []).map(function (a) { return words[a] || a; });
  return w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : (w[0] || 'worked on');
}

function sendDesignerEnrolmentEmails_(ss, submissionId, d, ownerName, ownerEmail, gardenLabel, score) {
  var link = CONSENT_PAGE + '?sub=' + encodeURIComponent(submissionId) + '&t=' + encodeURIComponent(d.token);
  var first = String(ownerName || '').split(' ')[0] || 'there';
  try {
    sendRegistrySignupEmail_({
      to: ownerEmail,
      subject: d.practice + ' would like to add your garden to the Ecological Registry',
      body: [
        'Hi ' + first + ',',
        '',
        d.practice + ' has asked to add ' + gardenLabel + ', a garden they ' + attestedPhrase_(d.attested) +
          ', to the Ecological Registry, a permanent record of what gardens become.',
        '',
        'Nothing is published until you say yes. If you agree, the garden gets a public profile with its ecological score, ' +
          'its suburb and species, credited to ' + d.practice + '. Your name and street address are never shown publicly, ' +
          'and the record starts as provisional until we review photographs.',
        '',
        'To confirm or decline, open this link:',
        link,
        '',
        'If you were not expecting this, you can simply ignore it and nothing will be published.',
        '',
        'Talk soon,',
        'Tyson & Natasha',
        'Ecological Registry',
        'ecologicalregistry.org'
      ].join('\n')
    });
  } catch (e) { logDebug_(ss, 'designer owner email', e); }
  try {
    sendRegistrySignupEmail_({
      to: d.email,
      subject: 'Garden received: ' + gardenLabel,
      body: [
        'Hi ' + (String(d.name || '').split(' ')[0] || 'there') + ',',
        '',
        'Thank you for adding ' + gardenLabel + ' to the Ecological Registry. Its provisional score came through at ' + score + '/100.',
        '',
        'We have emailed the garden\'s owner to confirm they are happy for it to be published. Once they agree, it will appear ' +
          'as a provisional record credited to ' + d.practice + ', marked Designer-attested for the ' +
          d.attested.join(', ') + '.',
        '',
        'Designer-attested records who made the garden. Verification is separate: it reviews what is growing and living there now, ' +
          'which we do from photographs. If you have photographs or a planting list for this garden, reply to this email with them.',
        '',
        'Reference: ' + submissionId,
        '',
        'Talk soon,',
        'Tyson & Natasha',
        'Ecological Registry'
      ].join('\n')
    });
  } catch (e) { logDebug_(ss, 'designer confirmation email', e); }
}

function logDebug_(ss, what, err) {
  try {
    var dbg = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
    dbg.appendRow([new Date().toISOString(), what, err && err.message ? err.message : String(err)]);
  } catch (e2) {}
}

/* GET ?action=owner_consent&sub=SUB-…&t=token[&decision=yes|no]
 * Without decision: returns what is being asked (for the consent page).
 * With decision: records it once. The token is single-purpose and per row. */
function handleOwnerConsent(params) {
  var sub = safeStr(params.sub || '', 60), tok = safeStr(params.t || '', 80);
  var decision = params.decision === 'yes' ? 'given' : params.decision === 'no' ? 'declined' : '';
  if (!sub || !tok) return jsonResp({ ok: false, error: 'This link is incomplete.' });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Submissions');
  if (!sheet || sheet.getLastColumn() < DESIGNER_COLS_END) return jsonResp({ ok: false, error: 'This link is not valid.' });
  var ids = sheet.getRange(2, 2, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
  var row = -1;
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === sub) { row = i + 2; break; }
  if (row < 0) return jsonResp({ ok: false, error: 'This link is not valid.' });
  var vals = sheet.getRange(row, DESIGNER_COL0, 1, DESIGNER_HEADERS.length).getValues()[0];
  var rec = {}; DESIGNER_HEADERS.forEach(function (h, k) { rec[h] = vals[k]; });
  if (rec.enroller_role !== 'designer' || !rec.owner_consent_token || String(rec.owner_consent_token) !== tok) {
    return jsonResp({ ok: false, error: 'This link is not valid.' });
  }
  var base = sheet.getRange(row, 1, 1, 32).getValues()[0];
  var info = { ok: true, garden_name: base[30] || '', suburb: base[31] || '', practice: rec.designer_practice,
               attested: String(rec.designer_attested || '').split(',').filter(String), status: rec.owner_consent };
  if (!decision) return jsonResp(info);
  if (rec.owner_consent === 'given' || rec.owner_consent === 'declined') {
    info.already = true; return jsonResp(info);
  }
  var at = new Date().toISOString();
  sheet.getRange(row, DESIGNER_COL0 + 7, 1, 2).setValues([[decision, at]]);
  if (decision === 'given') sheet.getRange(row, 20, 1, 2).setValues([[true, true]]);   // T, U
  else sheet.getRange(row, 24).setValue('owner_declined');                             // X review_status
  info.status = decision;
  try {
    MailApp.sendEmail(NOTIFY_EMAIL, 'Owner ' + (decision === 'given' ? 'CONFIRMED' : 'declined') + ': ' + (info.garden_name || sub),
      'The garden owner has ' + (decision === 'given' ? 'agreed to' : 'declined') + ' publication of ' + (info.garden_name || sub) +
      ', added by ' + rec.designer_practice + '.\nSubmission: ' + sub +
      (decision === 'given' ? '\n\nReady to review and promote (provisional, Designer-attested).' : '\n\nDo not publish.'));
  } catch (e) {}
  if (decision === 'given') {
    try {
      sendRegistrySignupEmail_({
        to: rec.designer_email,
        subject: 'Owner confirmed: ' + (info.garden_name || 'your garden'),
        body: 'Good news: the owner of ' + (info.garden_name || 'the garden') + ' has agreed to it being on the Ecological Registry. ' +
              'We will review it and publish the provisional record, credited to ' + rec.designer_practice + '.\n\nTalk soon,\nTyson & Natasha\nEcological Registry'
      });
    } catch (e) {}
  }
  return jsonResp(info);
}

/* ---- Printed garden sign orders -----------------------------------------
 * A signed-in steward orders a printed Registry sign from their profile.
 * Prices are set here, never taken from the request. No payment is taken
 * online: the order is logged in the Sign Orders sheet, G&S is notified, and
 * the steward is told we will be in touch to confirm and invoice.
 */
var SIGN_ORDERS_SHEET   = 'Sign Orders';
var SIGN_ORDERS_HEADERS = ['order_id', 'garden_id', 'email', 'type', 'unit_price_aud', 'qty', 'total_aud',
                           'delivery', 'note', 'status', 'ordered_at'];
var SIGN_TYPES = {
  laminated: { label: 'Laminated sign', price: 15 },
  foam:      { label: 'Foam board sign', price: 88 }
};

function handleOrderSign(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var token    = safeStr((params.session_token || '').trim(), 160);
  var type     = safeStr((params.type || '').trim().toLowerCase(), 20);
  var qty      = parseInt(params.qty, 10) || 1;
  var delivery = String(params.delivery || '') === 'post' ? 'post' : 'pickup';
  var note     = safeStr((params.note || '').trim(), 500);
  if (!gardenId || !token) return jsonResp({ ok: false, error: 'Sign in as steward first' });
  if (!SIGN_TYPES[type]) return jsonResp({ ok: false, error: 'Choose a sign type' });
  if (qty < 1 || qty > 5) return jsonResp({ ok: false, error: 'Up to five signs per order' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var email = _routingSteward(gardenId, token, ss);
  if (!email) return jsonResp({ ok: false, error: 'Not authorised' });

  var sheet = ss.getSheetByName(SIGN_ORDERS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(SIGN_ORDERS_SHEET);
    sheet.getRange(1, 1, 1, SIGN_ORDERS_HEADERS.length).setValues([SIGN_ORDERS_HEADERS]);
    sheet.setFrozenRows(1);
  }
  var t = SIGN_TYPES[type], total = t.price * qty;
  var orderId = 'SIGN-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  sheet.appendRow([orderId, gardenId, email, type, t.price, qty, total, delivery, note, 'new', new Date().toISOString()]);

  var line = qty + ' x ' + t.label + ' ($' + t.price + ' each), $' + total + ' total; ' +
             (delivery === 'post' ? 'posted' : 'collect from the Hawthorn studio');
  try {
    MailApp.sendEmail(NOTIFY_EMAIL, 'Sign order ' + orderId + ': ' + gardenId,
      'A steward has ordered a printed sign.\n\n' + line + '\nGarden: ' + gardenId +
      '\nSteward: ' + email + (note ? '\nNote: ' + note : '') +
      '\n\nRecorded in the Sign Orders sheet. Confirm, invoice and print.');
  } catch (e) {}
  try {
    sendRegistrySignupEmail_({
      to: email,
      subject: 'Your garden sign order',
      body: 'Thank you for ordering a sign for your garden.\n\n' + line + '.\n\n' +
            'We will be in touch shortly to confirm the details and send an invoice; nothing has been charged yet.' +
            (delivery === 'post' ? ' Please reply with the postal address if we do not already have it.' : '') +
            '\n\nOrder reference: ' + orderId + '\n\nTalk soon,\nTyson & Natasha\nEcological Registry'
    });
  } catch (e) {}
  return jsonResp({ ok: true, order_id: orderId, total: total });
}

function handleAddSpecies(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var species  = safeStr((params.species   || '').trim(), 200);
  var email    = safeStr((params.email     || '').toLowerCase().trim(), 254);
  if (!gardenId || !species) return jsonResp({ ok: false, error: 'garden_id and species required' });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STEWARD_SPECIES_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(STEWARD_SPECIES_SHEET);
    sheet.getRange(1, 1, 1, STEWARD_SPECIES_HEADERS.length).setValues([STEWARD_SPECIES_HEADERS]);
  }
  if (sheet.getLastRow() > 1) {
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === gardenId &&
          String(data[i][1]).trim().toLowerCase() === species.toLowerCase())
        return jsonResp({ ok: true, duplicate: true });
    }
  }
  sheet.appendRow([gardenId, species, email, new Date().toISOString()]);
  return jsonResp({ ok: true });
}

/*
 * invite_neighbour — a steward invites a neighbouring garden to register.
 * Records the invite and emails the neighbour. Gated to the garden's known
 * steward so the endpoint can't be used as an open email relay; rate-limited.
 */
function handleInviteNeighbour(payload) {
  var gardenId      = safeStr(String(payload.garden_id      || '').trim(), 40);
  var gardenName    = safeStr(String(payload.garden_name    || '').trim(), 120);
  var inviter       = safeStr(String(payload.inviter_email  || '').toLowerCase().trim(), 254);
  var neighbour     = safeStr(String(payload.neighbour_email|| '').toLowerCase().trim(), 254);
  var neighbourName = safeStr(String(payload.neighbour_name || '').trim(), 120);

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!gardenId || !EMAIL_RE.test(neighbour) || !EMAIL_RE.test(inviter)) {
    return jsonResp({ ok: false, error: 'garden_id, a valid your-email and neighbour email are required.' });
  }
  if (inviter === neighbour) {
    return jsonResp({ ok: false, error: 'The neighbour email must be different from your own.' });
  }
  if (!isKnownSteward(inviter, gardenId)) {
    return jsonResp({ ok: false, error: 'Only the garden\'s registered steward can send invitations.' });
  }

  // Rate-limit: max 5 invites per inviter per hour
  var cache   = CacheService.getScriptCache();
  var rlKey   = 'invite_' + hourBucket() + '_' + inviter;
  var rlCount = parseInt(cache.get(rlKey) || '0', 10);
  if (rlCount >= 5) {
    return jsonResp({ ok: false, error: 'Invitation limit reached for now — please try again later.' });
  }
  cache.put(rlKey, String(rlCount + 1), RATE_CACHE_TTL);

  // Record the invite
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Neighbour Invites');
  if (!sheet) {
    sheet = ss.insertSheet('Neighbour Invites');
    sheet.appendRow(['garden_id', 'garden_name', 'inviter_email', 'neighbour_email', 'neighbour_name', 'invited_at', 'status']);
    sheet.setFrozenRows(1);
  }
  sheet.appendRow([gardenId, gardenName, inviter, neighbour, neighbourName, new Date().toISOString(), 'invited']);

  // Email the neighbour
  var gname    = gardenName || 'a nearby garden';
  var greeting = neighbourName ? ('Hi ' + neighbourName + ',') : 'Hello,';
  try {
    MailApp.sendEmail({
      to:      neighbour,
      subject: 'You have been invited to the Ecological Registry',
      body: [
        greeting,
        '',
        'The steward of ' + gname + ', near you, has invited your garden to join the Ecological Registry —',
        'a public record of ecological gardens with field-noted baselines, scoring and verified stewardship.',
        '',
        'Neighbouring gardens that register strengthen a local wildlife corridor, and each one lifts the whole',
        'cluster\'s connectivity. Yours could be the next stepping-stone.',
        '',
        'See how it works and enrol your garden:',
        'https://ecologicalregistry.org/',
        '',
        'If this is not for you, you can simply ignore this email.',
        '',
        'Ecological Registry',
        'ecologicalregistry.org'
      ].join('\n')
    });
  } catch (mailErr) {
    try {
      var dbg = ss.getSheetByName('Debug log') || ss.insertSheet('Debug log');
      dbg.appendRow([new Date().toISOString(), 'invite email', mailErr.message]);
    } catch (e2) {}
  }

  // Notify G&S
  try {
    MailApp.sendEmail(NOTIFY_EMAIL, 'Neighbour invite — ' + gardenId,
      inviter + ' invited ' + neighbour + (neighbourName ? ' (' + neighbourName + ')' : '') +
      ' to register, from ' + gname + ' (' + gardenId + ').');
  } catch (e3) {}

  return jsonResp({ ok: true, message: 'Invitation sent.' });
}

/* ---- Log visibility (steward-controlled public/private per entry) ---- */
var LOG_VIS_SHEET   = 'Log Visibility';
var LOG_VIS_HEADERS = ['garden_id', 'entry_index', 'public', 'email', 'updated_at'];

function handleGetLogVisibility(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  if (!gardenId) return jsonResp({ ok: false, error: 'garden_id required' });

  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(LOG_VIS_SHEET);
  if (!sheet || sheet.getLastRow() <= 1) return jsonResp({ ok: true, overrides: {} });

  var data      = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  var overrides = {};
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]).trim() === gardenId) {
      var idx = parseInt(data[i][1], 10);
      overrides[idx] = (data[i][2] === true || String(data[i][2]).toUpperCase() === 'TRUE');
    }
  }
  return jsonResp({ ok: true, overrides: overrides });
}

function handleSetLogVisibility(params) {
  var gardenId = safeStr((params.garden_id || '').trim(), 40);
  var idx      = parseInt(params.entry_index, 10);
  var isPublic = params.public === 'true' || params.public === true;
  var email    = safeStr((params.email || '').toLowerCase().trim(), 254);

  if (!gardenId || isNaN(idx)) return jsonResp({ ok: false, error: 'garden_id and entry_index required' });

  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(LOG_VIS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_VIS_SHEET);
    sheet.getRange(1, 1, 1, LOG_VIS_HEADERS.length).setValues([LOG_VIS_HEADERS]);
  }

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === gardenId && parseInt(data[i][1], 10) === idx) {
        sheet.getRange(i + 2, 3, 1, 3).setValues([[isPublic, email, new Date().toISOString()]]);
        return jsonResp({ ok: true });
      }
    }
  }
  sheet.appendRow([gardenId, idx, isPublic, email, new Date().toISOString()]);
  return jsonResp({ ok: true });
}

/* ---- Garden Coordinates ---- */

/*
 * Called by assess.html after geocoding a garden address.
 * Appends a row to the "Garden Coords" sheet — latest row per
 * garden_id wins when get_all_coords reads it back.
 * No admin token required: writing a coord for a known garden_id
 * is low-risk and the sheet is private to the spreadsheet owner.
 */
function handleSaveGardenCoords(params) {
  var gardenId = safeStr(params.garden_id || '', 60);
  var lat      = parseFloat(params.lat);
  var lng      = parseFloat(params.lng);
  var address  = safeStr(params.address  || '', 200);

  if (!gardenId)          return jsonResp({ok: false, error: 'garden_id is required'});
  if (isNaN(lat) || isNaN(lng)) return jsonResp({ok: false, error: 'lat and lng must be numbers'});
  if (lat < -44 || lat > -10 || lng < 112 || lng > 155)
    return jsonResp({ok: false, error: 'Coordinates outside Australia'});

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var sheet  = ss.getSheetByName('Garden Coords');
  if (!sheet) {
    sheet = ss.insertSheet('Garden Coords');
    sheet.appendRow(['timestamp', 'garden_id', 'lat', 'lng', 'address']);
    sheet.setFrozenRows(1);
  }

  sheet.appendRow([new Date().toISOString(), gardenId, lat, lng, address]);
  return jsonResp({ok: true});
}

/*
 * Returns precise coords for every garden, merged from two sources:
 *   1. Submissions sheet cols AG/AH (garden_lat/lng from enrolment form)
 *   2. Garden Coords sheet (from assess.html geocoding — takes precedence)
 * Protected by ADMIN_TOKEN stored in Script Properties.
 * Set it once via the Apps Script editor console:
 *   PropertiesService.getScriptProperties().setProperty('ADMIN_TOKEN','your-token')
 */
function handleGetAllCoords(params) {
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  if (!stored || (params.admin_token || '') !== stored)
    return jsonResp({ok: false, error: 'Unauthorized'});

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var result = {};

  // Source 1: Submissions sheet — enrolment-form geocoded coords (cols AG=32, AH=33, Z=25, E=4)
  var subSheet = ss.getSheetByName('Submissions') || ss.getActiveSheet();
  if (subSheet && subSheet.getLastRow() > 1) {
    var lastCol = Math.max(subSheet.getLastColumn(), 34);
    var rows = subSheet.getRange(2, 1, subSheet.getLastRow() - 1, lastCol).getValues();
    for (var i = 0; i < rows.length; i++) {
      var pubGid = String(rows[i][25] || '').trim();   // col Z
      var sLat   = parseFloat(rows[i][32]);             // col AG
      var sLng   = parseFloat(rows[i][33]);             // col AH
      var sAddr  = String(rows[i][4]  || '').trim();   // col E
      if (pubGid && !isNaN(sLat) && !isNaN(sLng)) {
        result[pubGid] = {lat: sLat, lng: sLng, address: sAddr};
      }
    }
  }

  // Source 2: Garden Coords sheet — assess.html saves here; latest row wins
  var coordSheet = ss.getSheetByName('Garden Coords');
  if (coordSheet && coordSheet.getLastRow() > 1) {
    var cRows = coordSheet.getRange(2, 1, coordSheet.getLastRow() - 1, 5).getValues();
    for (var j = 0; j < cRows.length; j++) {
      var gid  = String(cRows[j][1] || '').trim();
      var cLat = parseFloat(cRows[j][2]);
      var cLng = parseFloat(cRows[j][3]);
      var cAddr = String(cRows[j][4] || '').trim();
      if (gid && !isNaN(cLat) && !isNaN(cLng)) {
        result[gid] = {lat: cLat, lng: cLng, address: cAddr || (result[gid] || {}).address || ''};
      }
    }
  }

  return jsonResp({ok: true, coords: result});
}

/*
 * Assign a garden_id to a verified submission and mark it registered.
 * Closes the self-enrolment -> registered loop: sets col Z published_garden_id
 * and col X review_status = 'verified' on the Submissions row, so the row no
 * longer sits in the gap (verified but unpublished) that hid the first
 * self-enrolments. Called by scripts/promote_submission.py once the garden is
 * in registry.json. Protected by ADMIN_TOKEN.
 */
function handleSetPublishedId(params) {
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  if (!stored || (params.admin_token || '') !== stored)
    return jsonResp({ok: false, error: 'Unauthorized'});
  var subId = String(params.submission_id || '').trim();
  var gid   = String(params.garden_id || '').trim();
  if (!subId || !gid) return jsonResp({ok: false, error: 'Missing submission_id or garden_id'});

  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Submissions');
  if (!sheet || sheet.getLastRow() < 2) return jsonResp({ok: false, error: 'No Submissions'});

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).trim() === subId) {     // col B submission_id
      var r = i + 2;
      sheet.getRange(r, 26).setValue(gid);          // col Z published_garden_id
      sheet.getRange(r, 24).setValue('verified');   // col X review_status
      return jsonResp({ok: true, submission_id: subId, published_garden_id: gid});
    }
  }
  return jsonResp({ok: false, error: 'submission_id not found'});
}

/*
 * Returns admin data for a single garden: steward contact, address, review
 * status, and the most precise coords available (Garden Coords tab wins over
 * Submissions sheet, since assess.html geocoding is newer / higher precision).
 * Protected by ADMIN_TOKEN stored in Script Properties.
 */
function handleGetGardenAdminData(params) {
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  if (!stored || (params.admin_token || '') !== stored)
    return jsonResp({ok: false, error: 'Unauthorized'});

  var gardenId = safeStr((params.garden_id || '').trim(), 60);
  if (!gardenId) return jsonResp({ok: false, error: 'garden_id required'});

  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var result = {
    garden_id: gardenId, found: false,
    lat: null, lng: null,
    garden_address: '', garden_suburb: '',
    steward_name: '', steward_email: '',
    review_status: '', submission_id: '', submitted_at: ''
  };

  // Source 1: Submissions sheet — col Z (index 25) = published_garden_id
  var subSheet = ss.getSheetByName('Submissions');
  if (subSheet && subSheet.getLastRow() > 1) {
    var lastCol = Math.max(subSheet.getLastColumn(), 34);
    var rows    = subSheet.getRange(2, 1, subSheet.getLastRow() - 1, lastCol).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][25] || '').trim().toLowerCase() !== gardenId.toLowerCase()) continue;
      result.found          = true;
      result.submitted_at   = String(rows[i][0]  || '');  // A
      result.submission_id  = String(rows[i][1]  || '');  // B
      result.steward_name   = String(rows[i][2]  || '');  // C
      result.steward_email  = String(rows[i][3]  || '');  // D
      result.garden_address = String(rows[i][4]  || '');  // E
      result.review_status  = String(rows[i][23] || '');  // X
      result.garden_suburb  = String(rows[i][31] || '');  // AF
      var sLat = parseFloat(rows[i][32]);                  // AG
      var sLng = parseFloat(rows[i][33]);                  // AH
      if (!isNaN(sLat) && !isNaN(sLng)) { result.lat = sLat; result.lng = sLng; }
      // keep scanning — latest matching row wins for mutable fields
    }
  }

  // Source 2: Garden Coords sheet — assess.html saves here; latest row wins
  var coordSheet = ss.getSheetByName('Garden Coords');
  if (coordSheet && coordSheet.getLastRow() > 1) {
    var cRows = coordSheet.getRange(2, 1, coordSheet.getLastRow() - 1, 5).getValues();
    for (var j = 0; j < cRows.length; j++) {
      if (String(cRows[j][1] || '').trim().toLowerCase() !== gardenId.toLowerCase()) continue;
      var cLat = parseFloat(cRows[j][2]);
      var cLng = parseFloat(cRows[j][3]);
      if (!isNaN(cLat) && !isNaN(cLng)) {
        result.lat = cLat;
        result.lng = cLng;
        result.coord_updated_at = String(cRows[j][0] || '');
        if (!result.garden_address && cRows[j][4]) result.garden_address = String(cRows[j][4]);
      }
    }
  }

  return jsonResp({ok: true, data: result});
}

/*
 * Stores a full garden record JSON for a given garden_id in the "Records" sheet.
 * Called via doPost with submission_type === 'save_garden_record'.
 * Protected by ADMIN_TOKEN.
 */
/*
 * Compares two garden records and returns an array of human-readable change
 * descriptions, e.g. "Added to species list: Eucalyptus tricarpa",
 * "Canopy cover 45% → 50%", "Moisture basin added", "Ecological score 65 → 62".
 * The activity_log itself is never diffed. Returns [] when nothing tracked changed.
 */
function diffGardenRecords(oldRec, newRec) {
  oldRec = oldRec || {};
  newRec = newRec || {};
  var changes = [];

  function get(obj, path) {
    var parts = path.split('.'), cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  // Scalar fields: "Label from → to". Third element is an optional unit suffix.
  var scalars = [
    ['garden_name',                             'Garden name'],
    ['typology',                                'Typology'],
    ['target_score',                            'Target score'],
    ['stewards',                                'Stewards'],
    ['designer',                                'Designer'],
    ['biodiversity.indigenous_species_current', 'Indigenous species'],
    ['biodiversity.structural_layers_current',  'Structural layers'],
    ['biodiversity.canopy_cover_pct_current',   'Canopy cover', '%'],
    ['biodiversity.weed_pressure',              'Weed pressure'],
    ['soil_water.soil_health_score',            'Soil health'],
    ['soil_water.water_function_score',         'Water function'],
    ['soil_water.mulch_depth_mm',               'Mulch depth', 'mm'],
    ['habitat.habitat_nodes',                   'Habitat nodes'],
    ['connectivity.park_name',                  'Adjacent park'],
    ['connectivity.park_distance_m',            'Park distance', 'm'],
    ['evidence.verification_level',             'Verification level'],
    ['score.total',                             'Ecological score']
  ];
  for (var i = 0; i < scalars.length; i++) {
    var path = scalars[i][0], label = scalars[i][1], unit = scalars[i][2] || '';
    var ov = get(oldRec, path), nv = get(newRec, path);
    if (nv === undefined) continue;
    if (String(ov == null ? '' : ov) === String(nv == null ? '' : nv)) continue;
    var from = (ov == null || ov === '') ? '—' : (ov + unit);
    changes.push(label + ' ' + from + ' → ' + (nv + unit));
  }

  // Free-text fields: note that they changed, don't dump the contents.
  var texts = [['description', 'Description'], ['notes', 'Notes']];
  for (var t = 0; t < texts.length; t++) {
    var to = get(oldRec, texts[t][0]), tn = get(newRec, texts[t][0]);
    if (tn !== undefined && String(to == null ? '' : to) !== String(tn == null ? '' : tn))
      changes.push(texts[t][1] + ' updated');
  }

  // Boolean feature flags: "Label added" / "Label removed".
  var bools = [
    ['biodiversity.indigenous_dominant',     'Indigenous-dominant status'],
    ['soil_water.has_rainwater_system',      'Rainwater system'],
    ['soil_water.has_moisture_basin',        'Moisture basin'],
    ['soil_water.has_swale',                 'Swale'],
    ['habitat.has_embedded_logs',            'Embedded logs'],
    ['habitat.has_rock_refuges',             'Rock refuges'],
    ['habitat.has_water_feature',            'Water feature'],
    ['habitat.has_nest_boxes',               'Nest boxes'],
    ['connectivity.adjacent_park',           'Adjacent park'],
    ['connectivity.corridor_node_confirmed', 'Corridor node'],
    ['evidence.has_photos',                  'Photos'],
    ['evidence.has_field_notes',             'Field notes'],
    ['evidence.has_species_list',            'Species list evidence'],
    ['evidence.has_fauna_record',            'Fauna record'],
    ['evidence.has_professional_assessment', 'Professional assessment']
  ];
  for (var j = 0; j < bools.length; j++) {
    var bo = !!get(oldRec, bools[j][0]), bn = !!get(newRec, bools[j][0]);
    if (bo !== bn) changes.push(bools[j][1] + (bn ? ' added' : ' removed'));
  }

  // List fields: what was added / removed.
  changes = changes.concat(diffList(
    get(oldRec, 'biodiversity.species_list'),
    get(newRec, 'biodiversity.species_list'), 'species list'));
  changes = changes.concat(diffList(
    faunaNames(get(oldRec, 'habitat.fauna_sightings')),
    faunaNames(get(newRec, 'habitat.fauna_sightings')), 'fauna sightings'));

  return changes;
}

function diffList(oldArr, newArr, label) {
  oldArr = oldArr || [];
  newArr = newArr || [];
  var out = [], oldSet = {}, newSet = {}, added = [], removed = [], i;
  for (i = 0; i < oldArr.length; i++) oldSet[String(oldArr[i]).toLowerCase()] = true;
  for (i = 0; i < newArr.length; i++) newSet[String(newArr[i]).toLowerCase()] = true;
  for (i = 0; i < newArr.length; i++) if (!oldSet[String(newArr[i]).toLowerCase()]) added.push(newArr[i]);
  for (i = 0; i < oldArr.length; i++) if (!newSet[String(oldArr[i]).toLowerCase()]) removed.push(oldArr[i]);
  if (added.length)   out.push('Added to ' + label + ': ' + added.join(', '));
  if (removed.length) out.push('Removed from ' + label + ': ' + removed.join(', '));
  return out;
}

function faunaNames(arr) {
  arr = arr || [];
  var out = [];
  for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].species) out.push(arr[i].species);
  return out;
}

function handleSaveGardenRecord(payload) {
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  if (!stored || (payload.admin_token || '') !== stored) {
    return jsonResp({ok: false, error: 'Unauthorized'});
  }
  var gardenId = safeStr(String(payload.garden_id || '').trim(), 60);
  var record   = payload.record;
  if (!gardenId || !record) return jsonResp({ok: false, error: 'Missing garden_id or record'});

  // Dedupe adjacent_registered_gardens by id before storing. Repeated invites /
  // nearest-garden adds have appended the same neighbour multiple times, which
  // inflates the connectivity score (the scorer counts verified entries). The
  // authority for adjacency is sync_registry's 500 m recompute; this just stops
  // the stored list drifting away from it. Keeps first occurrence.
  if (record.connectivity && record.connectivity.adjacent_registered_gardens) {
    var adj = record.connectivity.adjacent_registered_gardens, seen = {}, out = [];
    for (var ai = 0; ai < adj.length; ai++) {
      var k = adj[ai].garden_id || adj[ai].id || adj[ai].garden_name || adj[ai].name;
      if (k && seen[k]) continue;
      if (k) seen[k] = true;
      out.push(adj[ai]);
    }
    record.connectivity.adjacent_registered_gardens = out;
  }

  var now      = new Date().toISOString();

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Records');
  if (!sh) {
    sh = ss.insertSheet('Records');
    sh.appendRow(['garden_id', 'updated_at', 'json_blob']);
    sh.setFrozenRows(1);
  }

  var data      = sh.getDataRange().getValues();
  var foundRow  = -1;
  var oldRecord = null;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === gardenId) {
      foundRow = i + 1;
      try { oldRecord = JSON.parse(data[i][2]); } catch (e) { oldRecord = null; }
      break;
    }
  }

  // Auto-log what actually changed versus the previously stored record.
  // Runs for every save, so both the assessment tool and steward profile
  // edits get a descriptive change entry with no client-side log logic.
  // A no-op save (nothing changed) adds no entry.
  if (oldRecord) {
    var changes = diffGardenRecords(oldRecord, record);
    if (changes.length) {
      var editor = safeStr(String(payload.editor || 'Gardener & Son').trim(), 80) || 'Gardener & Son';
      var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      var dt     = new Date();
      record.activity_log = [{
        title:    'Record updated — ' + editor,
        date:     months[dt.getMonth()] + ' ' + dt.getFullYear(),
        ts:       dt.toISOString(),   // precise timestamp for the updates feed
        type:     'Record Update',
        category: 'record_update',
        public:   true,
        notes:    changes.join('; ') + '.'
      }].concat(record.activity_log || []);
    }
  }

  var jsonBlob = JSON.stringify(record);

  if (foundRow > 0) {
    sh.getRange(foundRow, 1, 1, 3).setValues([[gardenId, now, jsonBlob]]);
  } else {
    sh.appendRow([gardenId, now, jsonBlob]);
  }

  // Auto-link invited neighbours: if this garden's steward was invited by another
  // registered garden, create the mutual invited adjacency link now that it exists.
  try { linkInvitedNeighbours(gardenId); } catch (e) {}

  return jsonResp({ok: true, garden_id: gardenId, updated_at: now});
}

/* ---- Invited-neighbour auto-link -------------------------------------------
 * When an invited neighbour registers (this garden now has an id), find any
 * pending Neighbour Invites addressed to this garden's steward email and create a
 * MUTUAL invited adjacency link (source:'invited'), which counts regardless of the
 * 500 m radius and survives sync_registry (which preserves source:'invited').
 * Idempotent: each invite row is marked 'linked' once actioned. The link reaches
 * the public profile after the normal pipeline (pull_live_records -> sync -> commit).
 */
function linkInvitedNeighbours(gardenId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var inv = ss.getSheetByName('Neighbour Invites');
  if (!inv || inv.getLastRow() <= 1) return;

  var emails = _emailsForGarden(gardenId, ss);
  if (!emails.length) return;

  // cols: 0 garden_id(inviter) 2 inviter_email 3 neighbour_email 6 status
  var rows = inv.getRange(2, 1, inv.getLastRow() - 1, 7).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][6] || '').toLowerCase() === 'linked') continue;
    var nEmail = String(rows[i][3] || '').toLowerCase().trim();
    if (emails.indexOf(nEmail) < 0) continue;
    var inviterId = String(rows[i][0] || '').trim();
    if (!inviterId || inviterId === gardenId) continue;
    _addInvitedLink(inviterId, gardenId, ss);
    _addInvitedLink(gardenId, inviterId, ss);
    inv.getRange(i + 2, 7).setValue('linked');
  }
}

/* Steward email(s) for a garden: Steward Emails sheet + Submissions (col Z id -> col D email). */
function _emailsForGarden(gardenId, ss) {
  var out = [], g = gardenId.toLowerCase();
  var se = ss.getSheetByName('Steward Emails');
  if (se && se.getLastRow() > 1) {
    var sd = se.getRange(2, 1, se.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < sd.length; i++)
      if (String(sd[i][0]).toLowerCase() === g && sd[i][1]) out.push(String(sd[i][1]).toLowerCase().trim());
  }
  var sub = ss.getSheetByName('Submissions');
  if (sub && sub.getLastRow() > 1) {
    var bd = sub.getRange(2, 1, sub.getLastRow() - 1, 26).getValues();
    for (var j = 0; j < bd.length; j++)
      if (String(bd[j][25]).toLowerCase() === g && bd[j][3]) out.push(String(bd[j][3]).toLowerCase().trim());
  }
  return out;
}

/* Add a source:'invited' neighbour entry to gardenId's stored record (deduped by id). */
function _addInvitedLink(gardenId, neighbourId, ss) {
  var sh = ss.getSheetByName('Records');
  if (!sh) return;
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() !== gardenId) continue;
    var rec; try { rec = JSON.parse(data[i][2]); } catch (e) { return; }
    var c = rec.connectivity || (rec.connectivity = {});
    var adj = c.adjacent_registered_gardens || (c.adjacent_registered_gardens = []);
    for (var k = 0; k < adj.length; k++)
      if ((adj[k].garden_id || adj[k].id) === neighbourId) return;  // already linked
    adj.push({ id: neighbourId, garden_id: neighbourId,
               name: _gardenName(neighbourId, ss) || neighbourId,
               verified: true, source: 'invited' });
    sh.getRange(i + 1, 1, 1, 3).setValues([[gardenId, new Date().toISOString(), JSON.stringify(rec)]]);
    return;
  }
}

function _gardenName(gardenId, ss) {
  var sh = ss.getSheetByName('Records');
  if (!sh) return null;
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++)
    if (String(data[i][0]).trim() === gardenId) {
      try { return JSON.parse(data[i][2]).garden_name || null; } catch (e) { return null; }
    }
  return null;
}

/*
 * Returns the latest published garden record for a garden_id from the "Records" sheet.
 * Public (no token required) — the data is already public on the profile page.
 * Falls through to {ok:false} if not yet published, so profile pages can fall back to static JSON.
 */
function handleGetGardenRecord(params) {
  var gardenId = safeStr(String(params.garden_id || '').trim(), 60);
  if (!gardenId) return jsonResp({ok: false, error: 'Missing garden_id'});

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Records');
  if (!sh) return jsonResp({ok: false, error: 'No published records yet'});

  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === gardenId) {
      try {
        var record = JSON.parse(data[i][2]);
        // Strip precise coordinates — this endpoint is public. Precise coords are
        // steward-gated via get_precise_map. Fuzzed display_lat/lng + public park
        // coords remain. (Garden-extent geometry under canopy is left as-is; it is
        // client-gated on the profile.)
        delete record.garden_address; delete record.street_address; delete record.address;
        var pc = record.connectivity;
        if (pc) {
          delete pc.lat; delete pc.lng;
          delete pc.address; delete pc.garden_address; delete pc.street_address;
          var pa = pc.adjacent_registered_gardens || [];
          for (var k = 0; k < pa.length; k++) { delete pa[k].lat; delete pa[k].lng; }
        }
        // Canopy garden-extent geometry is precise property boundary — steward-gated
        // via get_precise_map, never public.
        if (record.canopy && record.canopy.existing) {
          delete record.canopy.existing.garden_extent_geojson;
        }
        return jsonResp({ok: true, data: record, updated_at: String(data[i][1])});
      } catch (e) {
        return jsonResp({ok: false, error: 'Stored record is invalid JSON'});
      }
    }
  }
  return jsonResp({ok: false, error: 'Not found'});
}

function hourBucket() {
  var d = new Date();
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' +
         pad(d.getUTCDate()) + '-' + pad(d.getUTCHours());
}

function pad(n) { return n < 10 ? '0' + n : String(n); }

function jsonResp(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* Private garden address: server-verified admin or garden-scoped steward session. */
function handleGetPrivateGardenDetails(params) {
  var gardenId = safeStr(String(params.garden_id || '').trim(), 60);
  var session = safeStr(String(params.session_token || '').trim(), 160);
  var admin = safeStr(String(params.admin_token || '').trim(), 160);
  if (!gardenId) return jsonResp({ok: false, error: 'garden_id required'});
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!(stored && admin === stored) && !(session && _validStewardSession(gardenId, session, ss))) {
    return jsonResp({ok: false, error: 'Not authorised'});
  }
  var record = _recordBlob(gardenId, ss) || {};
  var address = String(record.garden_address || record.street_address || record.address || (record.connectivity || {}).address || '').trim();
  var addressSheet = ss.getSheetByName('Garden Addresses');
  if (addressSheet && addressSheet.getLastRow() > 1) {
    var savedAddresses = addressSheet.getRange(2, 1, addressSheet.getLastRow() - 1, 3).getValues();
    for (var a = 0; a < savedAddresses.length; a++) {
      if (String(savedAddresses[a][0]).trim().toLowerCase() === gardenId.toLowerCase() && String(savedAddresses[a][1] || '').trim()) address = String(savedAddresses[a][1]).trim();
    }
  }
  var submissions = ss.getSheetByName('Submissions');
  if (submissions && submissions.getLastRow() > 1) {
    var rows = submissions.getRange(2, 1, submissions.getLastRow() - 1, Math.max(26, submissions.getLastColumn())).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][25] || '').trim().toLowerCase() === gardenId.toLowerCase()) address = String(rows[i][4] || '').trim();
    }
  }
  // The latest explicitly recorded address wins; do not reverse-geocode private data.
  var coords = ss.getSheetByName('Garden Coords');
  if (coords && coords.getLastRow() > 1) {
    var points = coords.getRange(2, 1, coords.getLastRow() - 1, 5).getValues();
    for (var j = 0; j < points.length; j++) {
      if (String(points[j][1] || '').trim().toLowerCase() === gardenId.toLowerCase() && String(points[j][4] || '').trim()) address = String(points[j][4]).trim();
    }
  }
  return jsonResp({ok: true, garden_id: gardenId, address: address});
}

function _neutralGardenSlug(gardenId) {
  return 'g-' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, gardenId, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('').slice(0, 12);
}

/* One-off editor-only migration. Logs counts, never addresses; safe to repeat. */
function migrateLegacyGardenAddresses() {
  var sources = [
    ['leopold', 'ER-AU-VIC-WHI-LEO-0001'],
    ['gardentrail', 'ER-AU-VIC-SH-GTR-0001'],
    ['welcome', 'ER-AU-VIC-SH-WEL-0001']
  ];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Garden Addresses');
  if (!sheet) {
    sheet = ss.insertSheet('Garden Addresses');
    sheet.appendRow(['garden_id', 'address', 'updated_at']); sheet.setFrozenRows(1);
  }
  var saved = {};
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues().forEach(function (row) { saved[String(row[0])] = String(row[1]); });
  }
  var preserved = 0;
  sources.forEach(function (source) {
    var response = UrlFetchApp.fetch('https://ecologicalregistry.org/data/' + source[0] + '.json', {muteHttpExceptions: false});
    var record = JSON.parse(response.getContentText());
    if (record.garden_id !== source[1]) throw new Error('Garden ID mismatch');
    var address = String(record.garden_address || saved[source[1]] || '').trim();
    if (!address) throw new Error('Legacy address unavailable for ' + source[1]);
    if (saved[source[1]] !== address) sheet.appendRow([source[1], address, new Date().toISOString()]);
    preserved++;
  });
  console.log('Private address migration complete: ' + preserved + ' garden addresses preserved.');
}

/* Invited designer pilot. Credentials and submissions stay in private sheets. */
var DESIGNER_PRACTICE_HEADERS = ['designer_id', 'name', 'contact_email', 'token_hash', 'created_at', 'status'];
var DESIGNER_SUBMISSION_HEADERS = ['submission_id', 'designer_id', 'created_at', 'updated_at', 'review_status', 'published_garden_id', 'payload_json', 'review_note'];
function _designerHash(token) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function _designerTable(ss, name, headers, create) {
  var sheet = ss.getSheetByName(name);
  if (!sheet && create) { sheet = ss.insertSheet(name); sheet.appendRow(headers); sheet.setFrozenRows(1); }
  return sheet;
}
function _designerRows(sheet, width) { return sheet && sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues() : []; }
function _designerPractice(row) { return {designer_id: String(row[0]), name: String(row[1]), contact_email: String(row[2]), created_at: String(row[4]), status: String(row[5])}; }
var DESIGNER_ACCESS_HEADERS = ['token_hash', 'designer_id', 'created_at', 'expires_at', 'used'];
var DESIGNER_SESSION_HEADERS = ['token_hash', 'designer_id', 'created_at', 'expires_at'];
function _designerRandomToken() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function _designerRequestAccess(payload, ss) {
  var message = 'If this email belongs to an active invited practice, a link has been sent. It expires in 30 minutes.';
  var email = safeStr(String(payload.email || '').toLowerCase(), 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResp({ok: true, message: message});
  var cache = CacheService.getScriptCache(), bucket = Math.floor(Date.now() / 3600000);
  var rateKey = 'designer_access_' + bucket + '_' + _designerHash(email);
  var count = Number(cache.get(rateKey) || 0);
  if (count >= 3) return jsonResp({ok: true, message: message});
  cache.put(rateKey, String(count + 1), 3600);
  var rows = _designerRows(ss.getSheetByName('Designer Practices'), 6);
  var row = rows.filter(function (r) { return String(r[2]).toLowerCase() === email && String(r[5]) === 'active'; })[0];
  if (!row) return jsonResp({ok: true, message: message});
  var token = _designerRandomToken(), now = new Date();
  _designerTable(ss, 'Designer Access Tokens', DESIGNER_ACCESS_HEADERS, true).appendRow([_designerHash(token), String(row[0]), now.toISOString(), new Date(now.getTime() + TOKEN_EXPIRY_MS).toISOString(), false]);
  try { MailApp.sendEmail({to: email, subject: 'Open your Ecological Registry designer portal', body: ['Open your practice portal using this one-use link:', '', 'https://ecologicalregistry.org/designer-dashboard.html#designer_claim=' + token, '', 'The link expires in 30 minutes. If you did not request it, ignore this email.'].join('\n')}); }
  catch (e) { console.error('Designer access email could not be sent'); }
  return jsonResp({ok: true, message: message});
}
function _designerVerifyAccess(payload, ss) {
  var token = String(payload.token || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) return jsonResp({ok: false, error: 'Invalid or expired link. Request a new link.'});
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return jsonResp({ok: false, error: 'Please try again.'});
  try {
    var sheet = ss.getSheetByName('Designer Access Tokens'), rows = _designerRows(sheet, 5), now = new Date();
    var practices = _designerRows(ss.getSheetByName('Designer Practices'), 6);
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (String(row[0]) !== _designerHash(token)) continue;
      var expiry = new Date(String(row[3])).getTime();
      var practice = practices.filter(function (r) { return String(r[0]) === String(row[1]) && String(r[5]) === 'active'; })[0];
      if (row[4] === true || String(row[4]) === 'true' || !isFinite(expiry) || expiry <= now.getTime() || !practice) break;
      sheet.getRange(i + 2, 5).setValue(true);
      var session = _designerRandomToken();
      _designerTable(ss, 'Designer Sessions', DESIGNER_SESSION_HEADERS, true).appendRow([_designerHash(session), String(row[1]), now.toISOString(), new Date(now.getTime() + STEWARD_SESSION_DAYS * 86400000).toISOString()]);
      return jsonResp({ok: true, session_token: session, designer_id: String(row[1])});
    }
    return jsonResp({ok: false, error: 'Invalid or expired link. Request a new link.'});
  } finally { lock.releaseLock(); }
}
function _designerExpireAccess(id, ss) {
  [['Designer Sessions', 4, 4], ['Designer Access Tokens', 5, 4]].forEach(function (spec) {
    var sheet = ss.getSheetByName(spec[0]), rows = _designerRows(sheet, spec[1]);
    rows.forEach(function (row, i) { if (String(row[1]) === id) sheet.getRange(i + 2, spec[2]).setValue(new Date().toISOString()); });
  });
}
function _designerAuthorise(token, ss) {
  if (!token || token.length > 160) return null;
  var hash = _designerHash(token), rows = _designerRows(ss.getSheetByName('Designer Practices'), 6);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][3]) === hash && String(rows[i][5]) === 'active') return _designerPractice(rows[i]);
  var sessions = _designerRows(ss.getSheetByName('Designer Sessions'), 4);
  for (var j = 0; j < sessions.length; j++) if (String(sessions[j][0]) === hash && new Date(String(sessions[j][3])).getTime() > Date.now()) {
    for (var k = 0; k < rows.length; k++) if (String(rows[k][0]) === String(sessions[j][1]) && String(rows[k][5]) === 'active') return _designerPractice(rows[k]);
  }
  return null;
}
function _designerNumber(value, min, max, integer, required) {
  if (value == null || value === '') { if (required) throw new Error('A required measurement is missing'); return null; }
  var n = Number(value);
  if (!isFinite(n) || n < min || n > max || (integer && Math.floor(n) !== n)) throw new Error('Measurement outside its permitted range');
  return n;
}
function _designerCandidate(input, practice) {
  input = input || {};
  var text = function (key, max) { return safeStr(input[key] || '', max); };
  var name = text('garden_name', 120), suburb = text('suburb', 80), state = text('state', 3).toUpperCase();
  var email = text('steward_email', 254).toLowerCase(), address = text('garden_address', 200);
  if (!name || !suburb || !address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Garden name, suburb, address and a valid steward email are required');
  if (['VIC','NSW','QLD','SA','WA','TAS','ACT','NT'].indexOf(state) < 0) throw new Error('Select an Australian state or territory');
  if (input.consent_record !== true || input.consent_public_profile !== true) throw new Error('Steward permission and public-profile consent are required');
  var species = (text('species_list', 6000).split(/\n|,/)).map(function (s) { return s.trim(); }).filter(Boolean);
  species = species.filter(function (s, i) { return species.indexOf(s) === i; });
  if (species.length > 250) throw new Error('Use no more than 250 species per submission');
  var count = _designerNumber(input.indigenous_species_current, 0, 10000, true, true);
  if (species.length > count) throw new Error('The species list cannot exceed the stated indigenous species count');
  var candidate = {
    garden_name: name, garden_type: 'Ecological Home Garden', suburb: suburb, state: state,
    description: text('description', 2000), stewards: text('public_steward_name', 120),
    designer: practice.name, designer_id: practice.designer_id, enroller: practice.name,
    managed_by: {type: 'designer', designer_id: practice.designer_id}, verifier: null, status: 'Provisional',
    area_sqm: _designerNumber(input.area_sqm, 0.1, 10000000, false, true), target_score: null,
    evc: {name: text('evc_name', 200), code: text('evc_code', 60), bioregion: '', bioregion_code: ''},
    biodiversity: {indigenous_species_current: count, indigenous_dominant: input.indigenous_dominant === true,
      structural_layers_current: _designerNumber(input.structural_layers_current, 0, 5, true, true),
      canopy_cover_pct_current: _designerNumber(input.canopy_cover_pct_current, 0, 100, false, true),
      indigenous_species_baseline: null, structural_layers_baseline: null, canopy_cover_pct_baseline: null,
      species_list: species, weed_pressure: ''},
    soil_water: {soil_health_score: _designerNumber(input.soil_health_score, 0, 5, false, false), soil_health_max: 5,
      water_function_score: _designerNumber(input.water_function_score, 0, 5, false, false), water_function_max: 5,
      soil_health_baseline: null, water_function_baseline: null, has_moisture_basin: input.has_moisture_basin === true,
      has_swale: input.has_swale === true, has_mulch: input.has_mulch === true},
    habitat: {habitat_nodes: _designerNumber(input.habitat_nodes, 0, 1000, true, true), habitat_nodes_baseline: null,
      has_embedded_logs: input.has_embedded_logs === true, has_rock_refuges: input.has_rock_refuges === true,
      has_water_feature: input.has_water_feature === true, has_nest_boxes: input.has_nest_boxes === true,
      fauna_sightings: [], planting_method: text('planting_method', 200)},
    connectivity: {park_distance_m: _designerNumber(input.park_distance_m, 0, 100000, false, false),
      park_name: '', adjacent_registered_gardens: [], corridor_node_confirmed: false,
      effective_ecological_area_ha: null, cluster_area_ha: null, display_lat: null, display_lng: null},
    evidence: {has_photos: false, has_field_notes: false, has_species_list: species.length > 0, has_fauna_record: false,
      has_professional_assessment: false, verification_level: 'self_reported', verification_label: 'Self-reported', assessor: practice.name},
    milestones: [], activity_log: [], council: '', ward: '', lga: '', typology: 'Designer-submitted garden',
    registry_role: 'Performer', trajectory: 'Emerging', notes: 'Designer-submitted inputs. Independent review required.'
  };
  var evidenceUrl = text('evidence_url', 1000);
  if (evidenceUrl && !/^https:\/\//i.test(evidenceUrl)) throw new Error('Evidence links must use HTTPS');
  return {candidate: candidate, garden_address: address, steward_email: email, evidence_url: evidenceUrl,
    private_notes: text('private_notes', 4000), consent_record: true, consent_public_profile: true};
}
function _designerSubmission(row, admin) {
  var data; try { data = JSON.parse(String(row[6])); } catch (e) { data = {}; }
  var result = {submission_id: String(row[0]), designer_id: String(row[1]), created_at: String(row[2]), updated_at: String(row[3]),
    review_status: String(row[4]), published_garden_id: String(row[5] || ''), review_note: String(row[7] || ''),
    garden_name: (data.candidate || {}).garden_name || '', suburb: (data.candidate || {}).suburb || ''};
  if (admin) result.payload = data;
  return result;
}
function _designerFindSubmission(ss, id) {
  var sheet = ss.getSheetByName('Designer Submissions'), rows = _designerRows(sheet, 8);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === id) return {sheet: sheet, row: rows[i], index: i + 2};
  return null;
}
function _designerPublicPortfolio(id) {
  var cache = CacheService.getScriptCache(), key = 'designer_public_registry_v1', content = cache.get(key);
  if (!content) {
    var response = UrlFetchApp.fetch('https://ecologicalregistry.org/data/registry.json', {muteHttpExceptions: false});
    content = response.getContentText(); cache.put(key, content, 60);
  }
  return (JSON.parse(content).gardens || []).filter(function (g) { return g.designer_id === id && !g.demo; }).map(function (g) {
    var status=g.status;
    if (/^data\/[a-zA-Z0-9_-]+\.json$/.test(g.data_file || '')) {
      var canonical=JSON.parse(UrlFetchApp.fetch('https://ecologicalregistry.org/' + g.data_file).getContentText());
      if (canonical.garden_id !== g.garden_id) throw Error('Canonical garden record unavailable');
      if (['Provisional','Design Proposal'].indexOf(canonical.status)>=0) status=canonical.status;
    }
    var quarantined=['Provisional','Design Proposal'].indexOf(status)>=0;
    return {garden_id: g.garden_id, garden_name: g.garden_name, suburb: g.suburb, state: g.state, score: quarantined ? null : g.score,
      rating: g.rating, badge_count: quarantined ? 0 : g.badge_count, verification_level: g.verification_level, verification_label: quarantined ? 'Unverified' : g.verification_label, status: status, profile_url: g.profile_url};
  });
}
function handleDesignerPortal(payload) {
  try {
    if (JSON.stringify(payload).length > 50000) return jsonResp({ok: false, error: 'Submission too large'});
    var ss = SpreadsheetApp.getActiveSpreadsheet(), action = String(payload.action || '');
    if (action === 'request_designer_access') return _designerRequestAccess(payload, ss);
    if (action === 'verify_designer_access') return _designerVerifyAccess(payload, ss);
    var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
    var admin = !!(stored && payload.admin_token === stored);
    var practice = admin ? null : _designerAuthorise(String(payload.designer_token || ''), ss);
    if (!admin && !practice) return jsonResp({ok: false, error: 'This access link is invalid or has been revoked.'});
    if (action === 'get_portfolio' && practice) {
      var own = _designerRows(ss.getSheetByName('Designer Submissions'), 8).filter(function (r) { return String(r[1]) === practice.designer_id; });
      return jsonResp({ok: true, practice: {designer_id: practice.designer_id, name: practice.name},
        gardens: _designerPublicPortfolio(practice.designer_id), submissions: own.map(function (r) { return _designerSubmission(r, false); })});
    }
    if (action === 'get_submission' && practice) {
      var owned = _designerFindSubmission(ss, safeStr(payload.submission_id, 80));
      if (!owned || String(owned.row[1]) !== practice.designer_id) return jsonResp({ok: false, error: 'Submission not found'});
      return jsonResp({ok: true, submission: _designerSubmission(owned.row, true)});
    }
    if (action === 'admin_overview' && admin) return jsonResp({ok: true,
      practices: _designerRows(ss.getSheetByName('Designer Practices'), 6).map(_designerPractice),
      submissions: _designerRows(ss.getSheetByName('Designer Submissions'), 8).map(function (r) { return _designerSubmission(r, true); })});
    if (action === 'export_submission' && admin) {
      var exportRow = _designerFindSubmission(ss, safeStr(payload.submission_id, 80));
      if (!exportRow || ['ready','published'].indexOf(String(exportRow.row[4])) < 0) return jsonResp({ok: false, error: 'Review the submission and mark it ready first.'});
      return jsonResp({ok: true, submission: _designerSubmission(exportRow.row, true)});
    }
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return jsonResp({ok: false, error: 'Please try again shortly.'});
    try {
      var now = new Date().toISOString();
      if (action === 'create_practice' && admin) {
        var name = safeStr(payload.name, 120), email = safeStr(payload.contact_email, 254).toLowerCase();
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A practice name and valid contact email are required');
        var id = safeStr(payload.designer_id || ('designer-' + Utilities.getUuid().replace(/-/g, '').slice(0,12)), 80);
        if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(id)) throw new Error('Designer ID must use lowercase letters, numbers and hyphens');
        var ps = _designerTable(ss, 'Designer Practices', DESIGNER_PRACTICE_HEADERS, true), pr = _designerRows(ps, 6);
        if (pr.some(function (r) { return String(r[0]) === id || String(r[2]).toLowerCase() === email; })) throw new Error('That designer ID or contact email is already registered');
        var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
        ps.appendRow([id, name, email, _designerHash(token), now, 'active']);
        return jsonResp({ok: true, designer_id: id, access_link: 'https://ecologicalregistry.org/designer-dashboard.html#access=' + token});
      }
      if (action === 'rotate_practice_token' && admin) {
        var rs = ss.getSheetByName('Designer Practices'), rotations = _designerRows(rs, 6);
        for (var q = 0; q < rotations.length; q++) if (String(rotations[q][0]) === payload.designer_id) {
          var rotated = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
          _designerExpireAccess(String(rotations[q][0]), ss);
          rs.getRange(q+2,4).setValue(_designerHash(rotated)); rs.getRange(q+2,6).setValue('active');
          return jsonResp({ok: true, access_link: 'https://ecologicalregistry.org/designer-dashboard.html#access=' + rotated});
        }
        throw new Error('Practice not found');
      }
      if (action === 'update_submission' && practice) {
        var edit = _designerFindSubmission(ss, safeStr(payload.submission_id, 80));
        if (!edit || String(edit.row[1]) !== practice.designer_id || ['pending','needs_changes'].indexOf(String(edit.row[4])) < 0) throw new Error('Submission is not available to revise');
        var revised = _designerCandidate(payload.garden, practice);
        edit.sheet.getRange(edit.index,4).setValue(now); edit.sheet.getRange(edit.index,5).setValue('pending'); edit.sheet.getRange(edit.index,7).setValue(JSON.stringify(revised));
        return jsonResp({ok: true, submission_id: String(edit.row[0])});
      }
      if (action === 'revoke_practice' && admin) {
        var prs = ss.getSheetByName('Designer Practices'), rr = _designerRows(prs, 6);
        for (var r = 0; r < rr.length; r++) if (String(rr[r][0]) === payload.designer_id) { _designerExpireAccess(String(rr[r][0]), ss); prs.getRange(r+2,6).setValue('revoked'); return jsonResp({ok: true}); }
        throw new Error('Practice not found');
      }
      if (action === 'submit_garden' && practice) {
        var request = safeStr(payload.request_id, 80);
        if (!/^[a-zA-Z0-9-]{16,80}$/.test(request)) throw new Error('Refresh the form before submitting');
        var table = _designerTable(ss, 'Designer Submissions', DESIGNER_SUBMISSION_HEADERS, true), existing = _designerRows(table, 8);
        var submissionId = 'DSG-' + request;
        for (var d = 0; d < existing.length; d++) if (String(existing[d][0]) === submissionId) {
          if (String(existing[d][1]) !== practice.designer_id) throw new Error('Submission identifier unavailable');
          return jsonResp({ok: true, submission_id: submissionId, duplicate: true});
        }
        if (existing.filter(function (row) { return String(row[1]) === practice.designer_id && String(row[2]).slice(0,10) === now.slice(0,10); }).length >= 20) throw new Error('The pilot accepts up to 20 gardens per practice per day');
        var candidate = _designerCandidate(payload.garden, practice);
        table.appendRow([submissionId, practice.designer_id, now, now, 'pending', '', JSON.stringify(candidate), '']);
        return jsonResp({ok: true, submission_id: submissionId});
      }
      if (action === 'review_submission' && admin) {
        var review = _designerFindSubmission(ss, safeStr(payload.submission_id, 80)), status = String(payload.review_status || '');
        if (!review || String(review.row[4]) === 'published') throw new Error('Submission unavailable for review');
        if (['pending','needs_changes','ready'].indexOf(status) < 0) throw new Error('Invalid review status');
        review.sheet.getRange(review.index,4).setValue(now); review.sheet.getRange(review.index,5).setValue(status);
        review.sheet.getRange(review.index,8).setValue(safeStr(payload.review_note, 2000));
        return jsonResp({ok: true});
      }
      if (action === 'mark_published' && admin) {
        var row = _designerFindSubmission(ss, safeStr(payload.submission_id, 80)), gid = safeStr(payload.garden_id, 60);
        if (!row || !/^[A-Z0-9-]{8,60}$/.test(gid) || ['ready','published'].indexOf(String(row.row[4])) < 0) throw new Error('A reviewed submission and valid garden ID are required');
        if (row.row[5] && String(row.row[5]) !== gid) throw new Error('This submission is already linked to another garden');
        var live = JSON.parse(UrlFetchApp.fetch('https://ecologicalregistry.org/data/' + _neutralGardenSlug(gid) + '.json').getContentText());
        if (live.garden_id !== gid || live.designer_id !== String(row.row[1])) throw new Error('Publish the matching garden record before confirming publication');
        var privateData = JSON.parse(String(row.row[6]));
        if (String(row.row[4]) !== 'published') {
          _designerTable(ss, 'Garden Addresses', ['garden_id','address','updated_at'], true).appendRow([gid, privateData.garden_address, now]);
          _designerTable(ss, 'Steward Emails', ['garden_id','steward_email','notes'], true).appendRow([gid, privateData.steward_email, 'Designer submission ' + row.row[0]]);
        }
        row.sheet.getRange(row.index,4).setValue(now); row.sheet.getRange(row.index,5).setValue('published'); row.sheet.getRange(row.index,6).setValue(gid);
        return jsonResp({ok: true, garden_id: gid});
      }
      return jsonResp({ok: false, error: 'Action not permitted'});
    } finally { lock.releaseLock(); }
  } catch (error) { return jsonResp({ok: false, error: error.message || 'Unable to complete this request'}); }
}

/* Upgrade requests: private routing only. No scoring inputs are changed. */
var ROUTING_HEADERS = ['request_id','garden_id','opportunity_id','designer_id','created','status','steward_consent','released_at','steward_email','response_deadline','accepted_by','updated_at'];
var ROUTING_AUDIT_HEADERS = ['request_id','timestamp','state','actor','note'];
function _routingWindowMs() {
  var minutes = Number(PropertiesService.getScriptProperties().getProperty('ROUTING_RESPONSE_MINUTES'));
  return isFinite(minutes) && minutes >= 1 ? minutes * 60000 : 14 * 86400000;
}
function _routingOpportunity(id) {
  var names = {indigenous_dominant:'Establish indigenous-dominant planting',soil_health_up:'Improve soil health',water_function_up:'Improve water function',moisture_basin:'Install a seasonal moisture basin',rainwater:'Add rainwater capture',swale:'Cut a swale on contour',logs:'Embed habitat logs',water_feature:'Add a small water feature',rocks:'Build rock refuges',nest_boxes:'Install nest boxes'};
  if (names[id]) return names[id];
  if (/^species_to_(6|12|20|30)$/.test(id)) return 'Increase indigenous species to ' + id.split('_').pop();
  if (/^layers_to_(2|3|4|5)$/.test(id)) return 'Establish structural layer ' + id.split('_').pop();
  if (/^canopy_to_(5|15|30|50)$/.test(id)) return 'Grow canopy cover to ' + id.split('_').pop() + '%';
  if (/^nodes_to_(1|3|5)$/.test(id)) return 'Establish habitat node ' + id.split('_').pop();
  return null;
}
function _routingRecord(gid) {
  var content = UrlFetchApp.fetch('https://ecologicalregistry.org/data/registry.json').getContentText();
  var garden = (JSON.parse(content).gardens || []).filter(function (g) { return g.garden_id === gid; })[0];
  if (!garden || garden.demo || !/^data\/[a-zA-Z0-9_-]+\.json$/.test(garden.data_file || '')) throw new Error('Garden record unavailable');
  var record = JSON.parse(UrlFetchApp.fetch('https://ecologicalregistry.org/' + garden.data_file).getContentText());
  if (record.garden_id !== gid) throw new Error('Garden record unavailable');
  return record;
}
function _routingSteward(gid, token, ss) {
  if (!_validStewardSession(gid, token, ss)) return null;
  var rows = _designerRows(ss.getSheetByName(STEWARD_SESSION_SHEET), 4);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]).toLowerCase() === gid.toLowerCase() && String(rows[i][2]) === token) return String(rows[i][1]);
  return null;
}
function _routingPractice(id, ss) {
  var row = _designerRows(ss.getSheetByName('Designer Practices'),6).filter(function (r) { return String(r[0]) === id && String(r[5]) === 'active'; })[0];
  return row ? _designerPractice(row) : null;
}
function _routingAudit(ss, row, actor, note) {
  _designerTable(ss,'Routing History',ROUTING_AUDIT_HEADERS,true).appendRow([row[0],new Date().toISOString(),row[5],actor,note || '']);
}
function _routingMail(ss, row, to, subject, body) {
  try { MailApp.sendEmail({to:to,subject:subject,body:body}); }
  catch (e) { _routingAudit(ss,row,'system','Notification failed; Registry follow-up required'); }
}
function _routingRelease(ss, sheet, index, row, reason) {
  var now = new Date().toISOString();row[5]='released';row[7]=now;row[11]=now;
  sheet.getRange(index,6).setValue('released');sheet.getRange(index,8).setValue(now);sheet.getRange(index,12).setValue(now);
  _routingAudit(ss,row,'system',reason);
  _routingMail(ss,row,NOTIFY_EMAIL,'Upgrade request released to Gardener & Son',[row[0],row[1],_routingOpportunity(row[2]),'Open the private Registry queue. Contact is available only through the consented request.'].join('\n'));
  _routingMail(ss,row,String(row[8]),'Your upgrade request is with Gardener & Son','Request '+row[0]+' has been released to Gardener & Son for follow-up. No work or payment has been committed.');
}
function _routingExpire(ss) {
  var sheet=ss.getSheetByName('Routing'),rows=_designerRows(sheet,ROUTING_HEADERS.length),now=Date.now();
  rows.forEach(function(row,i){if(String(row[5])==='offered' && new Date(String(row[9])).getTime()<=now)_routingRelease(ss,sheet,i+2,row,'Designer response window elapsed');});
}
function releaseExpiredRouting() {
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))return;
  try{_routingExpire(SpreadsheetApp.getActiveSpreadsheet());}finally{lock.releaseLock();}
}
function installRoutingReleaseTrigger() {
  if (!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='releaseExpiredRouting';})) ScriptApp.newTrigger('releaseExpiredRouting').timeBased().everyMinutes(15).create();
}
function _routingView(row, practice, admin) {
  var result={request_id:String(row[0]),garden_id:String(row[1]),opportunity_id:String(row[2]),opportunity_label:_routingOpportunity(String(row[2])),designer_id:String(row[3]),created:String(row[4]),status:String(row[5]),response_deadline:String(row[9]),released_at:String(row[7]||'')};
  var accepted=String(row[5])==='accepted' && practice && String(row[10])===practice.designer_id;
  var fallback=String(row[5])==='released' && (admin || practice && practice.designer_id==='gardener-and-son');
  if ((accepted || fallback || admin) && (row[6]===true || String(row[6])==='true')) result.steward_email=String(row[8]);
  return result;
}
function handleRouting(payload) {
  var ss=SpreadsheetApp.getActiveSpreadsheet(),lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return jsonResp({ok:false,error:'Please try again.'});
  try {
    var action=String(payload.action||''),stored=PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN'),admin=!!(stored && payload.admin_token===stored);
    var practice=admin?null:_designerAuthorise(String(payload.designer_token||''),ss);
    if(action==='create_request') {
      var gid=String(payload.garden_id||''),email=_routingSteward(gid,String(payload.session_token||''),ss),opp=String(payload.opportunity_id||'');
      if(!email)throw Error('Unlock your garden with a valid steward link first.');
      if(payload.steward_consent!==true)throw Error('Consent is required for each request.');
      if(!_routingOpportunity(opp))throw Error('This opportunity cannot be routed.');
      var record=_routingRecord(gid),designer=record.designer_id || '',target=_routingPractice(designer,ss);
      var table=_designerTable(ss,'Routing',ROUTING_HEADERS,true),rows=_designerRows(table,ROUTING_HEADERS.length);
      var duplicate=rows.filter(function(r){return String(r[1])===gid && String(r[2])===opp && String(r[5])!=='completed';})[0];
      if(duplicate)return jsonResp({ok:true,duplicate:true,request:_routingView(duplicate,null,false)});
      var now=new Date(),id='ROUTE-'+Utilities.getUuid(),deadline=new Date(now.getTime()+_routingWindowMs()).toISOString();
      var row=[id,gid,opp,designer,now.toISOString(),target?'offered':'released',true,target?'':now.toISOString(),email,deadline,'',now.toISOString()];
      table.appendRow(row);_routingAudit(ss,row,'steward','Consent: original designer first; Gardener & Son fallback; contact shared on accepted/released request');
      if(target)_routingMail(ss,row,target.contact_email,'New upgrade request for your attributed garden',[id,gid,_routingOpportunity(opp),'Respond by '+deadline,'Open https://ecologicalregistry.org/designer-dashboard.html to accept or decline. Steward contact is withheld until acceptance.'].join('\n'));
      else _routingMail(ss,row,NOTIFY_EMAIL,'New upgrade request for Gardener & Son',[id,gid,_routingOpportunity(opp),'No active original designer; see private fallback queue.'].join('\n'));
      _routingMail(ss,row,email,'Your upgrade request is recorded',[id,_routingOpportunity(opp),target?'The request goes first to your garden’s original designer, with a 14-day response window.':'The request is with Gardener & Son.','Contact is shared only under your request-specific consent. This is an enquiry, not a booking or payment.'].join('\n'));
      return jsonResp({ok:true,request:_routingView(row,null,false)});
    }
    if(!admin && !practice)throw Error('Unlock your designer portal first.');
    _routingExpire(ss);
    var sheet=ss.getSheetByName('Routing'),all=_designerRows(sheet,ROUTING_HEADERS.length);
    if(action==='get_queue')return jsonResp({ok:true,requests:all.filter(function(r){return admin || String(r[3])===practice.designer_id && String(r[5])!=='released' || practice.designer_id==='gardener-and-son' && String(r[5])==='released';}).map(function(r){return _routingView(r,practice,admin);})});
    var index=all.findIndex(function(r){return String(r[0])===String(payload.request_id||'');});if(index<0)throw Error('Request not found');var selected=all[index];
    if(action==='respond') {
      var fallback=String(selected[5])==='released' && (admin || practice && practice.designer_id==='gardener-and-son');
      var original=String(selected[5])==='offered' && practice && String(selected[3])===practice.designer_id;
      if(!fallback && !original)throw Error('Request not available to this practice.');
      if(payload.response==='declined' && original){_routingRelease(ss,sheet,index+2,selected,'Original designer declined');return jsonResp({ok:true});}
      if(payload.response!=='accepted')throw Error('Invalid response');
      var now=new Date().toISOString(),acceptedBy=practice?practice.designer_id:'gardener-and-son';selected[5]='accepted';selected[10]=acceptedBy;selected[11]=now;
      sheet.getRange(index+2,6).setValue('accepted');sheet.getRange(index+2,11).setValue(acceptedBy);sheet.getRange(index+2,12).setValue(now);_routingAudit(ss,selected,acceptedBy,'Accepted; request-specific contact consent recorded');
      _routingMail(ss,selected,String(selected[8]),'Your designer accepted the upgrade request','Request '+selected[0]+' was accepted by '+(practice?practice.name:'Gardener & Son')+'. Your consented contact is now available to that practice. Arrange any scope and price directly.');
      return jsonResp({ok:true,request:_routingView(selected,practice,admin)});
    }
    if(action==='complete' && admin && String(selected[5])==='accepted'){selected[5]='completed';sheet.getRange(index+2,6).setValue('completed');sheet.getRange(index+2,12).setValue(new Date().toISOString());_routingAudit(ss,selected,'registry-admin','Manually confirmed; scoring inputs remain unchanged');return jsonResp({ok:true});}
    throw Error('Action not permitted');
  }catch(e){return jsonResp({ok:false,error:e.message});}finally{lock.releaseLock();}
}

// Whitelist the lookup record; never persist arbitrary client objects or coordinates.
function enrolmentContextJson_(context) {
  if (!context || !context.original_vegetation) return '';
  var clean = {};
  ['original_vegetation', 'state_attempt'].forEach(function(key) {
    var v = context[key];
    if (!v || ['ok', 'nodata'].indexOf(v.status) < 0) return;
    var record = {};
    ['system', 'code', 'name', 'resolution', 'source', 'status'].forEach(function(k) {
      record[k] = v[k] == null ? null : safeStr(String(v[k]), 1500);
    });
    record.provenance = {};
    ['authority', 'dataset', 'dataset_version', 'service_url', 'lookup_method', 'queried_at', 'jurisdiction'].forEach(function(k) {
      var value = (v.provenance || {})[k];
      record.provenance[k] = value == null ? null : safeStr(String(value), 500);
    });
    clean[key] = record;
  });
  if (!clean.original_vegetation) return '';
  if (context.note) clean.note = safeStr(String(context.note), 500);
  return JSON.stringify(clean);
}
