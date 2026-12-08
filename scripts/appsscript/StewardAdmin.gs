/**
 * Private Registry review inbox. Every operation authenticates before reading
 * any garden, spreadsheet or Drive data. Nothing here publishes evidence,
 * changes a score, changes source review decisions or sends a message.
 */
var SA_WORKFLOWS = 'Steward Admin Workflow';
var SA_REVIEWS = 'Steward Admin Reviews';
var SA_CONTACTS = 'Steward Admin Contacts';
var SA_PHOTOS = 'Steward Admin Photos';
var SA_PHOTO_MAX_BYTES = 4 * 1024 * 1024;
var SA_REGISTRY_URL = 'https://ecologicalregistry.org/data/registry.json';

function _saText(value, max) {
  var s = String(value == null ? '' : value).trim();
  if (s.length > max) throw new Error('A field exceeds its permitted length.');
  return s;
}
function _saDate(value, optional) {
  var s = _saText(value, 40);
  if (!s && optional) return '';
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(s) || isNaN(Date.parse(s))) {
    throw new Error('Use an ISO date or timestamp.');
  }
  var calendar = s.slice(0, 10), d = new Date(calendar + 'T00:00:00Z');
  if (d.toISOString().slice(0, 10) !== calendar) throw new Error('Date is not valid.');
  return s;
}
function _saWhen(value) {
  if (value instanceof Date) return isNaN(value.getTime()) ? '' : value.toISOString();
  return String(value == null ? '' : value).trim();
}
function _saBool(value) { return value === true || String(value).toLowerCase() === 'true'; }
function _saHash(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8)
    .map(function(b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function _saItemId(source, key) { return source + '-' + _saHash(JSON.stringify(key)).slice(0, 32); }
function _saSafeUrl(value) {
  var s = String(value || '').trim();
  return /^https:\/\/[^\s<>"']+$/i.test(s) && s.length <= 2000 ? s : '';
}
function _saDriveId(value) {
  var s = String(value || ''), m = /(?:\/folders\/|\/d\/|[?&]id=)([A-Za-z0-9_-]{10,})/.exec(s);
  return m ? m[1] : (/^[A-Za-z0-9_-]{10,}$/.test(s) ? s : '');
}
function _saReadTable(ss, name, fallback) {
  var sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var width = Math.max(sheet.getLastColumn(), fallback.length);
  var rows = sheet.getRange(1, 1, sheet.getLastRow(), width).getValues();
  var headers = rows.shift().map(function(h) { return String(h || '').trim(); });
  return rows.map(function(row, i) {
    var out = Object.create(null); out._row = i + 2;
    for (var c = 0; c < width; c++) {
      var value = row[c] == null ? '' : row[c];
      if (headers[c]) out[headers[c]] = value;
      // Existing Apps Script writers use fixed positions, and some original
      // sheet headings are human labels. Preserve that positional contract.
      if (fallback[c]) out[fallback[c]] = value;
    }
    return out;
  });
}
function _saTable(ss, name, headers) {
  var s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(headers); s.setFrozenRows(1); }
  else if (!s.getLastRow()) s.appendRow(headers);
  return s;
}
function _saJson(value) {
  try { var parsed = JSON.parse(String(value || '{}')); return parsed && typeof parsed === 'object' ? parsed : {}; }
  catch (e) { throw new Error('A private review record could not be read.'); }
}
function _saPut(ss, name, headers, key, values) {
  var s = _saTable(ss, name, headers), rows = _saReadTable(ss, name, headers), found = null;
  rows.forEach(function(r) { if (String(r[headers[0]]) === key) found = r; });
  if (found) s.getRange(found._row, 1, 1, headers.length).setValues([values]);
  else s.appendRow(values);
}
function _saRegistry() {
  var cache = CacheService.getScriptCache(), raw = cache.get('steward_admin_registry_v1');
  if (!raw) {
    try {
      var response = UrlFetchApp.fetch(SA_REGISTRY_URL, {muteHttpExceptions: true});
      if (response.getResponseCode && response.getResponseCode() !== 200) throw new Error('Unavailable');
      raw = response.getContentText();
      var reg = JSON.parse(raw);
      if (!reg || !Array.isArray(reg.gardens)) throw new Error('Invalid ledger');
      // Cache the minimal identity projection, never private or total metadata.
      raw = JSON.stringify(reg.gardens.filter(function(g) { return g.garden_id; }).map(function(g) {
        return {garden_id: g.garden_id, garden_name: g.garden_name, suburb: g.suburb,
          demo: !!g.demo, verification_label: g.verification_label || '', profile_url: g.profile_url || '', data_file: g.data_file || ''};
      }));
      if (raw.length < 90000) cache.put('steward_admin_registry_v1', raw, 120);
    } catch (e) { throw new Error('The Registry ledger could not be loaded. Try again before making changes.'); }
  }
  var list = JSON.parse(raw);
  if (!Array.isArray(list)) throw new Error('The Registry ledger could not be loaded.');
  return list;
}
function _saEmptyWorkflow() {
  return {revision: 0, owner: '', waiting_on: 'studio', next_action: '', follow_up_on: '',
    seasonal_preference: 'unknown', preference_source: '', notes: '', last_contact_at: '', updated_at: ''};
}
function _saEmptyReview() { return {revision: 0, seen_at: '', reviewed_at: '', informed_at: '', note: ''}; }
function _saLatest(a, b) {
  if (!b || isNaN(Date.parse(b))) return a || '';
  return !a || Date.parse(b) > Date.parse(a) ? b : a;
}
function _saContext(ss) {
  var context = {ss: ss, warnings: []};
  ['gardens','items','uploads','reviews','contacts','folders','excluded','aliases','data_files','retained_assets','source_photos'].forEach(function(k) { context[k] = Object.create(null); });
  _saRegistry().forEach(function(g) {
    if (g.demo) { context.excluded[g.garden_id] = true; return; }
    if (/^data\/[A-Za-z0-9_-]+\.json$/.test(g.data_file)) context.data_files[g.garden_id] = g.data_file;
    context.gardens[g.garden_id] = {garden_id: g.garden_id, garden_name: g.garden_name || g.garden_id,
      suburb: g.suburb || '', stage: 'published', verification_label: g.verification_label || '',
      profile_url: /^\/gardens\/[A-Za-z0-9_/-]+(?:index\.html)?$/.test(g.profile_url) ? g.profile_url : '',
      steward_name: '', steward_email: '', claim: {status: 'unknown', last_requested_at: '', first_session_at: '', last_session_at: '', used_link_found: false},
      workflow: _saEmptyWorkflow(), counts: {items: 0, unseen: 0, needs_review: 0, photos: 0}, latest_received_at: ''};
  });
  function read(name, headers) {
    // A source failure is shown, not mistaken for an empty source.
    try { return _saReadTable(ss, name, headers); }
    catch (e) { context.warnings.push(name + ' could not be loaded.'); return []; }
  }
  function add(gid, item) {
    gid = context.aliases[gid] || gid;
    if (!context.gardens[gid]) return;
    (context.items[gid] || (context.items[gid] = [])).push(item);
  }
  var subHeaders = ['timestamp','submission_id','steward_name','steward_email','garden_address',
    'bio_q1_indigenous_species','bio_q2_indigenous_dominant','bio_q3_layers','bio_q4_canopy',
    'soil_q1_condition','soil_q2_water','soil_q3_features','habitat_q1_zones','habitat_q2_features','habitat_q3_wildlife',
    'conn_q1_park','evidence_q1_records','provisional_score_total','provisional_tier','consent_record','consent_public_score',
    'consent_contact_about_visit','consent_aggregate_stats','review_status','review_notes','published_garden_id',
    'evc_code','evc_name','garden_country','garden_region','garden_name','garden_suburb','garden_lat','garden_lng',
    'park_name','park_lat','park_lng','park_distance_m','area_sqm','effective_ecological_area_ha','ecological_context','enrol_src',
    'planting_stage','planted_month','photo_count','photo_folder'];
  read('Submissions', subHeaders).forEach(function(r) {
    var sub = String(r.submission_id || '').trim(), pub = String(r.published_garden_id || '').trim();
    if (!sub || context.excluded[pub]) return;
    var gid = context.gardens[pub] ? pub : sub;
    context.aliases[sub] = gid;
    if (!context.gardens[gid]) context.gardens[gid] = {garden_id: gid, garden_name: String(r.garden_name || r.garden_suburb || 'Unnamed garden'),
      suburb: String(r.garden_suburb || ''), stage: 'provisional', verification_label: 'Provisional',
      profile_url: '/provisional.html?id=' + encodeURIComponent(sub), steward_name: '', steward_email: '',
      claim: {status: 'unknown', last_requested_at: '', first_session_at: '', last_session_at: '', used_link_found: false},
      workflow: _saEmptyWorkflow(), counts: {items: 0, unseen: 0, needs_review: 0, photos: 0}, latest_received_at: ''};
    var garden = context.gardens[gid];
    garden.steward_name = String(r.steward_name || garden.steward_name || '');
    garden.steward_email = String(r.steward_email || garden.steward_email || '');
    var folder = _saDriveId(r.photo_folder);
    if (folder) {
      (context.folders[gid] || (context.folders[gid] = [])).push({folder_id: folder, received_at: _saWhen(r.timestamp), source: 'Enrolment photographs', submission_id: sub});
      garden.counts.photos += Math.max(0, parseInt(r.photo_count, 10) || 0);
    }
    var status = String(r.review_status || 'pending');
    add(gid, {item_id: _saItemId('submission', [sub,r.steward_name,r.garden_name,r.photo_folder,r.photo_count,r.review_notes]), type: 'submission', source: 'Enrolment',
      title: 'Garden registration', body: String(r.review_notes || 'Registration received; review the supplied evidence.'),
      received_at: _saWhen(r.timestamp), observed_at: '', source_url: '', source_review_status: status,
      requires_review: ['verified','rejected','owner_declined','published'].indexOf(status) === -1});
  });
  read('Steward Emails', ['garden_id','steward_email','notes']).forEach(function(r) {
    var g = context.gardens[String(r.garden_id || '')];
    if (g && r.steward_email) g.steward_email = String(r.steward_email);
  });
  read('Claim Tokens', ['token','garden_id','email','created_at','expires_at','used']).forEach(function(r) {
    var g = context.gardens[String(r.garden_id || '')]; if (!g) return;
    g.claim.last_requested_at = _saLatest(g.claim.last_requested_at, _saWhen(r.created_at));
    if (_saBool(r.used)) g.claim.used_link_found = true;
    if (!g.steward_email) g.steward_email = String(r.email || '');
  });
  read('Steward Sessions', ['garden_id','email','session_token','issued_at']).forEach(function(r) {
    var g = context.gardens[String(r.garden_id || '')], at = _saWhen(r.issued_at); if (!g || !at || isNaN(Date.parse(at))) return;
    g.claim.last_session_at = _saLatest(g.claim.last_session_at, at);
    if (!g.claim.first_session_at || Date.parse(at) < Date.parse(g.claim.first_session_at)) g.claim.first_session_at = at;
  });
  Object.keys(context.gardens).forEach(function(gid) {
    var g = context.gardens[gid];
    if (g.claim.first_session_at) add(gid, {item_id: _saItemId('access', [gid,g.claim.first_session_at]), type: 'profile_access',
      source: 'Profile access', title: 'Steward profile access confirmed',
      body: 'The earliest retained steward session was issued at this time. Check the existing conversation before welcoming the steward; this is not proof of their first ever sign-in.',
      received_at: g.claim.first_session_at, observed_at: '', source_url: '', requires_review: true});
    else if (g.claim.used_link_found) add(gid, {item_id: _saItemId('access', [gid,'used-link']), type: 'profile_access',
      source: 'Profile access', title: 'Used profile access link recorded',
      body: 'A retained access link has been used. Its redemption time is not recorded; the link-request time is not a completed-claim timestamp.',
      received_at: '', observed_at: '', source_url: '', requires_review: true});
  });
  read('Steward Notes', ['garden_id','title','date','type','notes','email','added_at']).forEach(function(r) {
    var gid = String(r.garden_id || '');
    add(gid, {item_id: _saItemId('note', [gid,r.title,_saWhen(r.date),r.notes,r.email,_saWhen(r.added_at)]), type: 'note',
      source: 'Steward field note', title: String(r.title || 'Field note'), body: String(r.notes || ''),
      received_at: _saWhen(r.added_at), observed_at: _saWhen(r.date), source_url: '', requires_review: true});
  });
  read('Steward Species', ['garden_id','species','email','added_at']).forEach(function(r) {
    var gid = String(r.garden_id || '');
    add(gid, {item_id: _saItemId('species', [gid,r.species,r.email,_saWhen(r.added_at)]), type: 'species',
      source: 'Steward species addition', title: String(r.species || 'Species addition'), body: 'Submitted by the steward; review against the garden evidence.',
      received_at: _saWhen(r.added_at), observed_at: '', source_url: '', requires_review: true});
  });
  read('Steward Links', ['garden_id','kind','value','email','status','submitted_at']).forEach(function(r) {
    var gid = String(r.garden_id || ''), status = String(r.status || 'pending');
    add(gid, {item_id: _saItemId('link', [gid,r.kind,r.value,r.email,_saWhen(r.submitted_at)]), type: 'link',
      source: 'Steward link suggestion', title: String(r.kind || 'Garden link'), body: String(r.value || ''),
      received_at: _saWhen(r.submitted_at), observed_at: '', source_url: '', source_review_status: status,
      requires_review: ['approved','rejected'].indexOf(status) === -1});
  });
  read('Claims', ['timestamp','garden_id','garden_name','opportunity_id','opportunity_action','opportunity_points','steward_name','steward_email','note','claimed_at','review_status','photo_url']).forEach(function(r) {
    var gid = String(r.garden_id || ''), status = String(r.review_status || 'pending');
    add(gid, {item_id: _saItemId('opportunity', [gid,r.opportunity_id,r.steward_email,_saWhen(r.claimed_at),_saWhen(r.timestamp),r.note,r.opportunity_action,r.photo_url]),
      type: 'opportunity', source: 'Steward opportunity claim', title: String(r.opportunity_action || 'Completed action to review'),
      body: String(r.note || ''), received_at: _saWhen(r.timestamp), observed_at: _saWhen(r.claimed_at),
      source_url: _saSafeUrl(r.photo_url), source_review_status: status,
      requires_review: ['approved','verified','rejected','complete','completed'].indexOf(status) === -1});
    var fileId = /^https:\/\/drive\.google\.com\//.test(String(r.photo_url || '')) ? _saDriveId(r.photo_url) : '';
    if (fileId && context.gardens[context.aliases[gid] || gid]) {
      gid = context.aliases[gid] || gid;
      (context.source_photos[gid] || (context.source_photos[gid] = [])).push({photo_id: _saItemId('drive',[gid,fileId]),
        name: String(r.opportunity_action || 'Opportunity evidence') + ' photograph', mime_type: '', received_at: _saWhen(r.timestamp),
        source: 'Opportunity evidence photograph', drive_url: _saSafeUrl(r.photo_url), available: true, _file_id: fileId});
      context.gardens[gid].counts.photos++;
    }
  });
  read('Sign Orders', ['order_id','garden_id','email','type','unit_price_aud','qty','total_aud','delivery','note','status','ordered_at']).forEach(function(r) {
    var gid = String(r.garden_id || ''), status = String(r.status || 'new');
    add(gid, {item_id: _saItemId('sign',[gid,r.order_id,r.qty,r.type,r.delivery,r.note]), type: 'sign_order', source: 'Steward sign order',
      title: 'Sign order ' + String(r.order_id || ''), body: String(r.qty || '') + ' × ' + String(r.type || '') + ' · ' + String(r.delivery || '') + (r.note ? '\n' + String(r.note) : ''),
      received_at: _saWhen(r.ordered_at), observed_at: '', source_url: '', source_review_status: status,
      requires_review: ['completed','cancelled','fulfilled'].indexOf(status) === -1});
  });
  read('Private Field Records', ['source_id','record_json']).forEach(function(r) {
    try {
      var note = _saJson(r.record_json), gid = String(note.garden_id || '');
      add(gid, {item_id: _saItemId('import', [String(r.source_id),note.title,note.body,note.assets]), type: 'import',
        source: note.source_type === 'studio' ? 'Studio evidence import' : 'Imported field record',
        title: String(note.title || 'Imported field record'), body: String(note.body || ''),
        received_at: _saWhen(note.imported_at), observed_at: _saWhen(note.created_at), source_url: _saSafeUrl(note.source_url),
        visibility: String(note.visibility || 'private'), asset_count: Array.isArray(note.assets) ? note.assets.length : 0, requires_review: false});
      if (context.gardens[context.aliases[gid] || gid] && Array.isArray(note.assets)) {
        gid = context.aliases[gid] || gid;
        note.assets.forEach(function(a,index) {
          var name = String(a.filename || a.name || a.archive_path || 'Retained attachment').split(/[\\/]/).pop();
          var fid = /^[A-Za-z0-9_-]{10,}$/.test(String(a.drive_file_id || '')) ? String(a.drive_file_id) : '';
          if (fid) {
            (context.source_photos[gid] || (context.source_photos[gid] = [])).push({photo_id: _saItemId('drive',[gid,fid]), name: name,
              mime_type: '', received_at: _saWhen(note.imported_at), source: 'Imported Drive attachment',
              drive_url: 'https://drive.google.com/file/d/' + fid + '/view', available: true, _file_id: fid});
            context.gardens[gid].counts.photos++;
            return;
          }
          (context.retained_assets[gid] || (context.retained_assets[gid] = [])).push({photo_id: _saItemId('retained',[gid,r.source_id,index,name]),
            name: name, mime_type: '', received_at: _saWhen(note.imported_at), source: 'Imported attachment reference',
            caption: 'Retained with the original import; attach the file here to make it viewable.', drive_url: '', available: false});
        });
      }
    } catch (e) { context.warnings.push('One imported field record could not be read.'); }
  });
  // Control-state reads fail closed. An unreadable revision must never become 0.
  _saReadTable(ss, SA_WORKFLOWS, ['garden_id','workflow_json']).forEach(function(r) {
    var id = String(r.garden_id || ''), g = context.gardens[context.aliases[id] || id];
    if (g) {
      var saved = Object.assign(_saEmptyWorkflow(), _saJson(r.workflow_json));
      if (!g.workflow.revision || String(saved.updated_at) >= String(g.workflow.updated_at)) g.workflow = saved;
    }
  });
  _saReadTable(ss, SA_REVIEWS, ['item_id','garden_id','review_json']).forEach(function(r) {
    var id = String(r.garden_id);
    context.reviews[String(r.item_id)] = {garden_id: context.aliases[id] || id, review: Object.assign(_saEmptyReview(), _saJson(r.review_json))};
  });
  _saReadTable(ss, SA_PHOTOS, ['photo_id','garden_id','evidence_json']).forEach(function(r) {
    var id = String(r.garden_id), gid = context.aliases[id] || id, p = _saJson(r.evidence_json); if (!context.gardens[gid]) return;
    p.photo_id = String(r.photo_id); (context.uploads[gid] || (context.uploads[gid] = [])).push(p);
    context.gardens[gid].counts.photos++;
    add(gid, {item_id: p.photo_id, type: 'photo', source: p.source === 'email' ? 'Email evidence filed by studio' : p.source === 'steward' ? 'Steward evidence filed by studio' : 'Studio photograph',
      title: String(p.filename || 'Photograph'), body: String(p.caption || ''), received_at: String(p.received_at || p.created_at || ''),
      observed_at: '', source_url: '', requires_review: true});
  });
  _saReadTable(ss, SA_CONTACTS, ['contact_id','garden_id','contact_json']).forEach(function(r) {
    var id = String(r.garden_id), gid = context.aliases[id] || id, contact = _saJson(r.contact_json); if (!context.gardens[gid]) return;
    contact.contact_id = String(r.contact_id); (context.contacts[gid] || (context.contacts[gid] = [])).push(contact);
    context.gardens[gid].workflow.last_contact_at = _saLatest(context.gardens[gid].workflow.last_contact_at, String(contact.occurred_at || ''));
  });
  Object.keys(context.gardens).forEach(function(gid) {
    var g = context.gardens[gid], items = context.items[gid] || [];
    g.claim.status = g.claim.used_link_found || g.claim.last_session_at ? 'claimed' : g.claim.last_requested_at ? 'link_requested' : 'unknown';
    var seenIds = {};
    context.items[gid] = items.filter(function(i) {
      if (seenIds[i.item_id]) return false; seenIds[i.item_id] = true;
      var review = context.reviews[i.item_id];
      i.review = review && review.garden_id === gid ? review.review : _saEmptyReview();
      i.needs_review = !!i.requires_review && !i.review.reviewed_at;
      g.counts.items++; if (!i.review.seen_at) g.counts.unseen++; if (i.needs_review) g.counts.needs_review++;
      g.latest_received_at = _saLatest(g.latest_received_at, i.received_at); delete i.requires_review; return true;
    }).sort(function(a, b) { return String(b.received_at).localeCompare(String(a.received_at)); });
  });
  return context;
}

function _saPhotoList(context, gid, metadata) {
  var photos = [], ids = {}, warnings = [];
  (context.uploads[gid] || []).forEach(function(p) {
    ids[p.drive_file_id] = true;
    photos.push({photo_id: p.photo_id, name: p.filename, mime_type: p.mime_type,
      received_at: p.received_at, source: p.source, caption: p.caption || '',
      drive_url: 'https://drive.google.com/file/d/' + encodeURIComponent(p.drive_file_id) + '/view',
      available: true, _file_id: p.drive_file_id});
  });
  (context.source_photos[gid] || []).forEach(function(p) {
    if (ids[p._file_id]) return; ids[p._file_id] = true; photos.push(p);
  });
  (context.folders[gid] || []).forEach(function(info) {
    try {
      var files = DriveApp.getFolderById(info.folder_id).getFiles(), count = 0;
      while (files.hasNext()) {
        var file = files.next(), id = file.getId(), mime = file.getMimeType();
        if (ids[id] || ['image/jpeg','image/png','image/webp'].indexOf(mime) === -1) continue;
        ids[id] = true;
        if (++count > 200) { warnings.push('An enrolment photo folder has more than 200 images; only the first 200 are listed.'); break; }
        photos.push({photo_id: _saItemId('drive', [gid,id]), name: file.getName(), mime_type: mime,
          received_at: info.received_at, source: info.source, drive_url: file.getUrl(), available: true, _file_id: id});
      }
    } catch (e) { warnings.push('An enrolment photo folder could not be opened.'); }
  });
  if (metadata) {
    var names = {};
    photos.forEach(function(p) { names[String(p.name).toLowerCase()] = true; });
    (context.retained_assets[gid] || []).forEach(function(p) {
      if (!names[String(p.name).toLowerCase()]) { photos.push(p); names[String(p.name).toLowerCase()] = true; }
    });
    if (context.data_files[gid]) {
      try {
        var response = UrlFetchApp.fetch('https://ecologicalregistry.org/' + context.data_files[gid], {muteHttpExceptions: true});
        if (response.getResponseCode && response.getResponseCode() !== 200) throw new Error('Unavailable');
        var canonical = JSON.parse(response.getContentText());
        if (canonical.garden_id !== gid) throw new Error('Garden mismatch');
        (canonical.evidence_log || []).forEach(function(e) {
          var name = String(e.filename || '');
          if (!/\.(?:jpe?g|png|webp)$/i.test(name) || /[\\/]/.test(name) || names[name.toLowerCase()]) return;
          names[name.toLowerCase()] = true;
          photos.push({photo_id: _saItemId('held',[gid,name,e.received]), name: name, mime_type: '',
            received_at: String(e.received || ''), source: 'Recorded private evidence', caption: 'Evidence is recorded as held privately; upload the saved file to connect its preview.',
            drive_url: '', available: false});
        });
        if (canonical.evidence && canonical.evidence.public_photo_consent === true) (canonical.public_photos || []).forEach(function(p) {
          var src = String(p.src || '');
          if (!/^\/?(?:gardens|images)\/[A-Za-z0-9._/-]+\.(?:jpe?g|png|webp)$/i.test(src) || src.indexOf('..') !== -1) return;
          var name = src.split('/').pop(), lower = name.toLowerCase(), received = '';
          if (photos.some(function(photo) { return String(photo.name).toLowerCase() === lower && photo.available; })) return;
          // A connected, consented image replaces an unavailable filename
          // reference; an already-connected private original retains priority.
          photos = photos.filter(function(photo) {
            if (String(photo.name).toLowerCase() !== lower) return true;
            received = photo.received_at || received; return false;
          });
          names[lower] = true;
          photos.push({photo_id: _saItemId('public',[gid,src]), name: name, mime_type: '', received_at: received, source: 'Published with photo permission',
            caption: String(p.alt || ''), public_url: 'https://ecologicalregistry.org/' + src.replace(/^\//,''), drive_url: '', available: true});
        });
      } catch (e) { warnings.push('The published garden evidence record could not be loaded. Other connected evidence is shown.'); }
    }
  }
  return {photos: photos, warnings: warnings};
}
function _saPublicPhotos(photos) {
  return photos.map(function(p) { var out = Object.assign({}, p); delete out._file_id; return out; });
}
function _saWorkflowInput(raw, previous) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Provide workflow fields.');
  var allowed = ['owner','waiting_on','next_action','follow_up_on','seasonal_preference','preference_source','notes'];
  Object.keys(raw).forEach(function(k) { if (allowed.indexOf(k) === -1) throw new Error('Unknown workflow field: ' + k); });
  var next = Object.assign({}, previous);
  ['owner','next_action','preference_source','notes'].forEach(function(k) {
    if (Object.prototype.hasOwnProperty.call(raw,k)) next[k] = _saText(raw[k], k === 'notes' ? 4000 : k === 'owner' ? 120 : 1000);
  });
  if (Object.prototype.hasOwnProperty.call(raw,'waiting_on')) {
    if (['studio','steward','none'].indexOf(raw.waiting_on) === -1) throw new Error('Choose who is next to act.');
    next.waiting_on = raw.waiting_on;
  }
  if (Object.prototype.hasOwnProperty.call(raw,'follow_up_on')) {
    var due = _saDate(raw.follow_up_on, true); if (due && due.length !== 10) throw new Error('Use a calendar date for follow-up.'); next.follow_up_on = due;
  }
  if (Object.prototype.hasOwnProperty.call(raw,'seasonal_preference')) {
    if (['unknown','wanted','paused','opted_out'].indexOf(raw.seasonal_preference) === -1) throw new Error('Choose a contact preference.');
    next.seasonal_preference = raw.seasonal_preference;
  }
  if (next.seasonal_preference !== previous.seasonal_preference && next.seasonal_preference !== 'unknown' && !next.preference_source) {
    throw new Error('Record the source of this contact preference.');
  }
  next.revision = previous.revision + 1; next.updated_at = new Date().toISOString(); return next;
}
function _saRevision(expected, actual) { return Number.isInteger(expected) && expected === actual; }
function _saUpload(context, gid, p) {
  var requestId = _saText(p.request_id, 120); if (!/^[A-Za-z0-9_-]{8,120}$/.test(requestId)) throw new Error('A stable request ID is required.');
  var photoId = _saItemId('photo', [gid,requestId]);
  var old = (context.uploads[gid] || []).find(function(x) { return x.photo_id === photoId || x.request_id === requestId; });
  if (old) return {ok: true, photo_id: old.photo_id, duplicate: true};
  var filename = _saText(p.filename, 160); if (!filename || /[\x00-\x1f/\\]/.test(filename)) throw new Error('Provide a valid filename.');
  var source = String(p.source || 'studio'); if (['email','studio','steward'].indexOf(source) === -1) throw new Error('Choose an evidence source.');
  var received = p.received_at ? _saDate(p.received_at, false) : new Date().toISOString();
  var caption = _saText(p.caption, 2000), data = String(p.data_url || '');
  if (data.length > Math.ceil(SA_PHOTO_MAX_BYTES * 4 / 3) + 100) throw new Error('Photographs must be at most 4 MB.');
  var match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match) throw new Error('Use a JPEG, PNG or WebP photograph.');
  var bytes = Utilities.base64Decode(match[2]), b = bytes.map(function(x) { return (x + 256) % 256; });
  if (!bytes.length || bytes.length > SA_PHOTO_MAX_BYTES) throw new Error('Photographs must be at most 4 MB.');
  var valid = match[1] === 'jpeg' ? b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 :
    match[1] === 'png' ? b.length >= 8 && [137,80,78,71,13,10,26,10].every(function(x,i) { return b[i] === x; }) :
    b.length >= 12 && String.fromCharCode.apply(null,b.slice(0,4)) === 'RIFF' && String.fromCharCode.apply(null,b.slice(8,12)) === 'WEBP';
  if (!valid) throw new Error('The file content does not match its image type.');
  var properties = PropertiesService.getScriptProperties(), rootId = properties.getProperty('STEWARD_ADMIN_PHOTO_ROOT');
  var root = rootId ? DriveApp.getFolderById(rootId) : DriveApp.createFolder('Ecological Registry — Admin evidence (private)');
  if (!rootId) properties.setProperty('STEWARD_ADMIN_PHOTO_ROOT', root.getId());
  root.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  var folders = root.getFoldersByName(gid), folder = folders.hasNext() ? folders.next() : root.createFolder(gid);
  folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  // Deterministic filename recovers an interrupted write without duplicating files.
  var storedName = photoId + '_' + filename, found = folder.getFilesByName(storedName);
  var file = found.hasNext() ? found.next() : folder.createFile(Utilities.newBlob(bytes, 'image/' + match[1], storedName));
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  var evidence = {request_id: requestId, drive_file_id: file.getId(), filename: filename, mime_type: 'image/' + match[1],
    received_at: received, source: source, caption: caption, created_at: new Date().toISOString()};
  _saPut(context.ss, SA_PHOTOS, ['photo_id','garden_id','evidence_json'], photoId, [photoId,gid,JSON.stringify(evidence)]);
  return {ok: true, photo_id: photoId, duplicate: false};
}

function handleStewardAdmin(payload) {
  var p = payload || {}, stored = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN') || '';
  if (!stored || typeof p.admin_token !== 'string' || p.admin_token !== stored) return jsonResp({ok: false, code: 'unauthorised', error: 'Admin access is required.'});
  var actions = ['overview','garden','save_workflow','review_item','log_contact','photo','upload_evidence'];
  if (actions.indexOf(p.action) === -1) return jsonResp({ok: false, code: 'invalid', error: 'Unknown admin operation.'});
  var lock = null;
  try {
    var writing = ['save_workflow','review_item','log_contact','upload_evidence'].indexOf(p.action) !== -1;
    if (writing) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(20000)) return jsonResp({ok: false, code: 'busy', error: 'Another update is in progress. Try again.'});
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet(), context = _saContext(ss);
    if (writing && context.warnings.length) return jsonResp({ok: false, code: 'unavailable',
      error: 'Some source records could not be loaded. Reload before saving changes.', warnings: context.warnings});
    if (p.action === 'overview') return jsonResp({ok: true, schema_version: 1,
      gardens: Object.keys(context.gardens).map(function(id) { return context.gardens[id]; }).sort(function(a,b) { return a.garden_name.localeCompare(b.garden_name); }), warnings: context.warnings});
    var gid = _saText(p.garden_id, 100), garden = context.gardens[gid];
    if (!garden) return jsonResp({ok: false, code: 'not_found', error: 'Garden not found.'});
    if (p.action === 'garden') {
      var list = _saPhotoList(context, gid, true);
      garden.counts.photos = list.photos.length;
      return jsonResp({ok: true, garden: garden, items: context.items[gid] || [], photos: _saPublicPhotos(list.photos),
        contacts: (context.contacts[gid] || []).sort(function(a,b) { return String(b.occurred_at).localeCompare(String(a.occurred_at)); }),
        warnings: context.warnings.concat(list.warnings)});
    }
    if (p.action === 'save_workflow') {
      if (!_saRevision(p.expected_revision, garden.workflow.revision)) return jsonResp({ok: false, code: 'conflict', error: 'This workflow changed. Reload it before saving.', workflow: garden.workflow});
      var workflow = _saWorkflowInput(p.workflow, garden.workflow);
      _saPut(ss, SA_WORKFLOWS, ['garden_id','workflow_json'], gid, [gid,JSON.stringify(workflow)]);
      return jsonResp({ok: true, workflow: workflow});
    }
    if (p.action === 'review_item') {
      var item = (context.items[gid] || []).find(function(i) { return i.item_id === p.item_id; });
      if (!item) return jsonResp({ok: false, code: 'not_found', error: 'Contribution not found.'});
      if (!_saRevision(p.expected_revision, item.review.revision)) return jsonResp({ok: false, code: 'conflict', error: 'This contribution changed. Reload it before saving.', review: item.review});
      var review = Object.assign({},item.review), input = p.review;
      if (!input || typeof input !== 'object') throw new Error('Provide review fields.');
      Object.keys(input).forEach(function(k) { if (['seen','reviewed','informed','note'].indexOf(k) === -1) throw new Error('Unknown review field.'); });
      ['seen','reviewed','informed'].forEach(function(k) {
        if (!Object.prototype.hasOwnProperty.call(input,k)) return;
        if (typeof input[k] !== 'boolean') throw new Error('Review states must be true or false.');
        review[k + '_at'] = input[k] ? review[k + '_at'] || new Date().toISOString() : '';
      });
      if (review.reviewed_at && !review.seen_at) review.seen_at = review.reviewed_at;
      if (Object.prototype.hasOwnProperty.call(input,'note')) review.note = _saText(input.note, 4000);
      review.revision++; review.updated_at = new Date().toISOString();
      _saPut(ss, SA_REVIEWS, ['item_id','garden_id','review_json'], item.item_id, [item.item_id,gid,JSON.stringify(review)]);
      return jsonResp({ok: true, review: review});
    }
    if (p.action === 'log_contact') {
      var rid = _saText(p.request_id, 120); if (!/^[A-Za-z0-9_-]{8,120}$/.test(rid)) throw new Error('A stable request ID is required.');
      var cid = _saItemId('contact',[gid,rid]), existing = (context.contacts[gid] || []).find(function(c) { return c.contact_id === cid || c.request_id === rid; });
      if (existing) return jsonResp({ok: true, contact: existing, duplicate: true});
      var raw = p.contact || {}, channel = String(raw.channel || ''), direction = String(raw.direction || '');
      if (['email','phone','visit','other'].indexOf(channel) === -1 || ['outbound','inbound'].indexOf(direction) === -1) throw new Error('Choose contact channel and direction.');
      var summary = _saText(raw.summary, 4000); if (!summary) throw new Error('Describe the contact.');
      var url = _saSafeUrl(raw.source_url); if (raw.source_url && !url) throw new Error('Source links must use HTTPS.');
      var contact = {contact_id: cid, request_id: rid, occurred_at: _saDate(raw.occurred_at, false), channel: channel, direction: direction,
        summary: summary, source_url: url, recorded_at: new Date().toISOString()};
      _saPut(ss, SA_CONTACTS, ['contact_id','garden_id','contact_json'], cid, [cid,gid,JSON.stringify(contact)]);
      return jsonResp({ok: true, contact: contact, duplicate: false});
    }
    if (p.action === 'photo') {
      var available = _saPhotoList(context, gid), asset = available.photos.find(function(a) { return a.photo_id === p.photo_id; });
      if (!asset) return jsonResp({ok: false, code: 'not_found', error: 'Photograph not found for this garden.'});
      var f = DriveApp.getFileById(asset._file_id), mime = f.getMimeType();
      if (['image/jpeg','image/png','image/webp'].indexOf(mime) === -1 || f.getSize() > SA_PHOTO_MAX_BYTES) throw new Error('This image cannot be previewed; open its private Drive link.');
      var bytes = f.getBlob().getBytes();
      if (bytes.length > SA_PHOTO_MAX_BYTES) throw new Error('This image is too large to preview.');
      return jsonResp({ok: true, name: asset.name, mime_type: mime, data_url: 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes)});
    }
    if (p.action === 'upload_evidence') return jsonResp(_saUpload(context,gid,p));
  } catch (e) {
    // Errors never include raw Drive IDs, URLs carrying keys, tokens or stack traces.
    var message = String(e.message || 'The operation could not be completed.');
    var safe = /^(A field|Use an ISO|Date is not|A private review|The Registry ledger|Provide |Unknown workflow|Choose |Use a calendar|Record the source|A stable request|Photographs must|Use a JPEG|The file content|Review states|Unknown review|Describe |Source links|This image)/.test(message);
    return jsonResp({ok: false, code: message.indexOf('Registry ledger') !== -1 ? 'unavailable' : 'invalid', error: safe ? message : 'The private review operation could not be completed. Please try again.'});
  } finally { if (lock) { try { lock.releaseLock(); } catch (e2) {} } }
}
