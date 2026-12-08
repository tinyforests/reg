/* Private Registry review inbox. All private operations require server-checked admin access. */
(function (root) {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbwGIau58khBRKYgq5SYwu0QjCWPa5h2dKyz4nPoeU9YMKlPN5BRXUz0LmzF7jZrqrRC/exec';
  var SESSION_KEY = 'er_steward_admin_session';
  var MAX_PHOTO_BYTES = 4 * 1024 * 1024;

  function today() {
    var parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    var values = {}; parts.forEach(function (p) { values[p.type] = p.value; });
    return values.year + '-' + values.month + '-' + values.day;
  }
  function dateLabel(value, withTime) {
    if (!value) return 'Not recorded';
    var raw = String(value);
    if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(raw)) return raw;
    var date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T12:00:00Z' : raw);
    if (!isFinite(date.getTime())) return raw;
    var options = { timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', year: 'numeric' };
    if (withTime && raw.indexOf('T') !== -1) { options.hour = 'numeric'; options.minute = '2-digit'; }
    return new Intl.DateTimeFormat('en-AU', options).format(date);
  }
  function safeUrl(raw, origin) {
    if (!raw || typeof raw !== 'string') return '';
    try {
      var url = new URL(raw, origin || 'https://ecologicalregistry.org');
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch (e) { return ''; }
  }
  function preferenceLabel(value) {
    return ({ wanted: 'Seasonal notes wanted', paused: 'Seasonal notes paused', opted_out: 'Contact opted out', unknown: 'Contact preference unknown' })[value] || 'Contact preference unknown';
  }
  function publicPhotoUrl(raw) {
    var url = safeUrl(raw);
    if (!url) return '';
    var parsed = new URL(url);
    return parsed.hostname === 'ecologicalregistry.org' && /^\/(gardens|images)\/[A-Za-z0-9._/-]+\.(jpe?g|png|webp)$/i.test(parsed.pathname) && !parsed.search && !parsed.hash ? url : '';
  }
  function due(garden, day) {
    var value = (garden.workflow || {}).follow_up_on;
    return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= (day || today());
  }
  function matches(garden, filter, query, day) {
    var count = garden.counts || {}, workflow = garden.workflow || {};
    if (filter === 'review' && !count.needs_review) return false;
    if (filter === 'unseen' && !count.unseen) return false;
    if (filter === 'followup' && !due(garden, day)) return false;
    if (filter === 'awaiting' && workflow.waiting_on !== 'steward') return false;
    if (filter === 'paused' && ['paused', 'opted_out'].indexOf(workflow.seasonal_preference) < 0) return false;
    if (filter === 'provisional' && garden.stage !== 'provisional') return false;
    var haystack = [garden.garden_name, garden.garden_id, garden.suburb, garden.steward_name, garden.steward_email, workflow.owner, workflow.next_action].join(' ').toLowerCase();
    return !query || haystack.indexOf(query.toLowerCase().trim()) !== -1;
  }
  function photoData(value) {
    var match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(value || ''));
    if (!match || match[2].length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 4) throw new Error('The photograph could not be displayed safely.');
    return { mime: 'image/' + match[1], base64: match[2] };
  }
  var helpers = { today: today, dateLabel: dateLabel, safeUrl: safeUrl, publicPhotoUrl: publicPhotoUrl, due: due, matches: matches, photoData: photoData };
  if (typeof module === 'object' && module.exports) module.exports = helpers;
  if (!root.document) return;

  var document = root.document;
  var state = { token: '', session: 0, detailEpoch: 0, overviewEpoch: 0, gardens: [], selectedId: '', detail: null, requests: new Set(), blobs: new Map(), photoLoads: new Map(), busy: false };
  var $ = function (id) { return document.getElementById(id); };
  function node(tag, text, className) { var element = document.createElement(tag); if (text !== undefined && text !== null) element.textContent = String(text); if (className) element.className = className; return element; }
  function button(text, className, click) { var b = node('button', text, className); b.type = 'button'; if (click) b.addEventListener('click', click); return b; }
  function badge(text, className) { return node('span', text, 'badge' + (className ? ' ' + className : '')); }
  function link(text, raw) { var url = safeUrl(raw, root.location.origin); if (!url) return node('span', text, 'helper'); var a = node('a', text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function status(element, message, error) { if (!element) return; element.textContent = message || ''; element.classList.toggle('error', !!error); }
  function cancelled() { var error = new Error('Request superseded'); error.stale = true; return error; }
  function current(scope) { return !!state.token && state.session === scope.session && state.detailEpoch === scope.epoch && state.selectedId === scope.gardenId; }
  function scope() { return { session: state.session, epoch: state.detailEpoch, gardenId: state.selectedId }; }
  function ignored(error) { return error && (error.stale || error.name === 'AbortError'); }
  function formDirty(form) { form.addEventListener('input', function () { form.dataset.dirty = 'true'; }); form.addEventListener('change', function () { form.dataset.dirty = 'true'; }); }
  function disableControls(container) {
    var controls = Array.from(container.querySelectorAll('button,input,textarea,select')).map(function (element) { return { element: element, disabled: element.disabled }; });
    controls.forEach(function (control) { control.element.disabled = true; });
    return function () { controls.forEach(function (control) { control.element.disabled = control.disabled; }); };
  }
  function unsaved() { return !!$('detailContent').querySelector('[data-dirty="true"]'); }
  function clearImages() { state.blobs.forEach(function (url) { URL.revokeObjectURL(url); }); state.blobs.clear(); state.photoLoads.clear(); if ($('photoDialog').open) $('photoDialog').close(); $('fullPhoto').removeAttribute('src'); $('fullPhoto').alt = ''; $('fullPhotoCaption').textContent = ''; }
  function clearDetail() { state.detailEpoch++; state.detail = null; clearImages(); $('detailContent').replaceChildren(); $('detailContent').hidden = true; }
  function removeSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }
  function lock(message) {
    state.session++; state.detailEpoch++; state.overviewEpoch++; state.token = ''; state.gardens = []; state.selectedId = ''; state.detail = null;
    state.requests.forEach(function (controller) { controller.abort(); }); state.requests.clear(); removeSession(); clearImages();
    try { sessionStorage.setItem('er_steward_admin_locked', '1'); } catch (e) {}
    $('gardenList').replaceChildren(); $('detailContent').replaceChildren(); $('overviewWarnings').replaceChildren(); $('overviewWarnings').hidden = true;
    $('inboxApp').hidden = true; $('accessPanel').hidden = false; $('signOut').hidden = true; $('adminKey').value = '';
    $('detailEmpty').hidden = false; $('detailLoading').hidden = true; $('detailContent').hidden = true;
    status($('globalStatus'), ''); status($('accessStatus'), message || 'Inbox locked.');
  }
  function request(action, values) {
    var session = state.session, token = state.token;
    if (!token) return Promise.reject(new Error('Open the inbox with your admin key first.'));
    var controller = new AbortController(), timedOut = false; state.requests.add(controller);
    var timer = setTimeout(function () { timedOut = true; controller.abort(); }, 65000);
    var payload = Object.assign({}, values || {}, { submission_type: 'steward_admin', action: action, admin_token: token });
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (response) { if (!response.ok) throw new Error('The Registry service could not be reached. Please try again.'); return response.json(); })
      .then(function (data) {
        if (session !== state.session || token !== state.token) throw cancelled();
        if (!data || data.ok !== true) {
          var error = new Error((data && data.error) || 'The admin service is unavailable. Check that the latest Registry backend is deployed.');
          error.response = data || {};
          if (data && ['unauthorised', 'unauthorized', 'auth'].indexOf(data.code) !== -1) lock('Admin access was not accepted. Enter your current Registry admin key.');
          throw error;
        }
        return data;
      }).catch(function (error) {
        if (timedOut && session === state.session) throw new Error('The Registry is taking too long to respond. Please try again.');
        throw error;
      }).finally(function () { clearTimeout(timer); state.requests.delete(controller); });
  }
  function warningBox(container, warnings) {
    container.replaceChildren(); container.hidden = !warnings || !warnings.length;
    if (!warnings || !warnings.length) return;
    container.append(node('strong', 'Some records could not be loaded.'));
    var list = node('ul'); warnings.forEach(function (warning) { list.append(node('li', warning)); }); container.append(list);
  }
  function setFilter(filter) { $('queueFilter').value = filter; renderList(); }
  function renderSummary() {
    $('countAll').textContent = state.gardens.length;
    $('countReview').textContent = state.gardens.filter(function (garden) { return (garden.counts || {}).needs_review > 0; }).length;
    $('countFollowup').textContent = state.gardens.filter(function (garden) { return due(garden); }).length;
    $('countAwaiting').textContent = state.gardens.filter(function (garden) { return (garden.workflow || {}).waiting_on === 'steward'; }).length;
  }
  function renderList() {
    var filter = $('queueFilter').value, query = $('gardenSearch').value;
    document.querySelectorAll('[data-summary]').forEach(function (element) { element.classList.toggle('selected', element.dataset.summary === filter); element.setAttribute('aria-pressed', String(element.dataset.summary === filter)); });
    var gardens = state.gardens.filter(function (garden) { return matches(garden, filter, query); });
    gardens.sort(function (a, b) {
      var attentionA = due(a) ? 0 : ((a.counts || {}).needs_review ? 1 : 2), attentionB = due(b) ? 0 : ((b.counts || {}).needs_review ? 1 : 2);
      return attentionA - attentionB || String((a.workflow || {}).follow_up_on || '9999').localeCompare(String((b.workflow || {}).follow_up_on || '9999')) || String(a.garden_name).localeCompare(String(b.garden_name));
    });
    $('visibleCount').textContent = gardens.length + ' shown'; $('gardenList').replaceChildren();
    gardens.forEach(function (garden) {
      var workflow = garden.workflow || {}, counts = garden.counts || {};
      var choice = button('', 'garden-choice', function () { selectGarden(garden.garden_id); }); choice.setAttribute('aria-pressed', String(garden.garden_id === state.selectedId));
      choice.append(node('strong', garden.garden_name || garden.garden_id), node('span', [garden.suburb, garden.steward_name].filter(Boolean).join(' · ') || (garden.stage === 'provisional' ? 'Provisional record' : 'Published record'), 'garden-meta'));
      var indicators = node('span', null, 'choice-indicators');
      if (counts.needs_review) indicators.append(badge(counts.needs_review + ' to review', 'attention'));
      if (due(garden)) indicators.append(badge('Due ' + dateLabel(workflow.follow_up_on), 'attention'));
      else if (workflow.follow_up_on) indicators.append(badge(dateLabel(workflow.follow_up_on)));
      if (['paused', 'opted_out'].indexOf(workflow.seasonal_preference) !== -1) indicators.append(badge(workflow.seasonal_preference === 'paused' ? 'Paused' : 'Opted out', 'quiet'));
      if (!indicators.childNodes.length) indicators.append(badge(garden.stage === 'provisional' ? 'Provisional' : (garden.verification_label || 'Published')));
      choice.append(indicators);
      if (workflow.next_action) choice.append(node('span', workflow.next_action, 'choice-action'));
      $('gardenList').append(choice);
    });
    if (!gardens.length) $('gardenList').append(node('p', 'No garden records match this view.', 'no-results'));
  }
  function loadOverview(options) {
    options = options || {}; var session = state.session, epoch = ++state.overviewEpoch;
    if (!options.quiet) { $('refreshInbox').disabled = true; status($('globalStatus'), 'Loading the inbox…'); }
    return request('overview').then(function (data) {
      if (session !== state.session || epoch !== state.overviewEpoch) throw cancelled();
      if (!Array.isArray(data.gardens)) throw new Error('The admin service returned an incomplete inbox. Please check the backend deployment.');
      state.gardens = data.gardens; renderSummary(); renderList(); warningBox($('overviewWarnings'), data.warnings || []);
      $('lastLoaded').textContent = 'Updated ' + dateLabel(new Date().toISOString(), true);
      if (!options.quiet) status($('globalStatus'), '');
      return data;
    }).catch(function (error) { if (!ignored(error) && session === state.session) status($('globalStatus'), error.message, true); throw error; })
      .finally(function () { if (session === state.session && epoch === state.overviewEpoch) $('refreshInbox').disabled = false; });
  }
  function refreshSummary() { return loadOverview({ quiet: true }).catch(function () {}); }
  function refreshCurrent() { if (state.selectedId) return selectGarden(state.selectedId, true); return Promise.resolve(); }
  function selectGarden(gardenId, force) {
    if (!force && gardenId === state.selectedId && state.detail) return Promise.resolve();
    if (unsaved() && !root.confirm('Leave the unsaved changes in this garden and reload the record?')) return Promise.resolve();
    state.selectedId = gardenId; clearDetail(); var selected = scope(); renderList();
    $('detailEmpty').hidden = true; $('detailLoading').hidden = false;
    return request('garden', { garden_id: gardenId }).then(function (data) {
      if (!current(selected)) throw cancelled();
      if (!data.garden || data.garden.garden_id !== gardenId || !Array.isArray(data.items) || !Array.isArray(data.photos)) throw new Error('The garden detail could not be read. Please refresh it.');
      state.detail = data; renderDetail(data, selected); $('detailLoading').hidden = true; $('detailContent').hidden = false;
      try { history.replaceState(null, '', location.pathname + '?garden=' + encodeURIComponent(gardenId)); } catch (e) {}
    }).catch(function (error) {
      if (ignored(error) || !current(selected)) return;
      $('detailLoading').hidden = true; $('detailContent').hidden = false; $('detailContent').replaceChildren();
      var box = node('div', null, 'notice error'); box.append(node('h3', 'This garden could not be loaded'), node('p', error.message), button('Try again', 'secondary', function () { selectGarden(gardenId, true); })); $('detailContent').append(box);
    });
  }
  function field(form, labelText, name, type, value, options) {
    var wrapper = node('div', null, 'form-field'), label = node('label', labelText), input;
    var id = form.id + '-' + name; label.htmlFor = id;
    if (type === 'select') { input = node('select'); (options || []).forEach(function (o) { var option = node('option', o[1]); option.value = o[0]; input.append(option); }); }
    else if (type === 'textarea') input = node('textarea');
    else { input = node('input'); input.type = type || 'text'; }
    input.id = id; input.name = name; input.value = value || ''; input.autocomplete = 'off'; wrapper.append(label, input); form.append(wrapper); return input;
  }
  function panel(title, intro, className) { var box = node('section', null, 'panel' + (className ? ' ' + className : '')); var heading = node('div', null, 'panel-heading'); heading.append(node('h3', title)); box.append(heading); if (intro) box.append(node('p', intro, 'panel-intro')); return box; }
  function recordFact(list, label, value) { var pair = node('div'); pair.append(node('dt', label)); var description = node('dd'); if (value && value.nodeType) description.append(value); else description.textContent = value || 'Not recorded'; pair.append(description); list.append(pair); }
  function saveError(target, error, selected) {
    if (ignored(error) || !current(selected)) return;
    status(target, error.message, true);
    if (error.response && error.response.code === 'conflict') { target.append(document.createTextNode(' '), button('Reload garden', 'secondary', refreshCurrent)); }
  }
  function renderDetail(data, selected) {
    var garden = data.garden, workflow = garden.workflow || {}, host = $('detailContent'); host.replaceChildren();
    var header = node('header', null, 'garden-header'); header.append(node('div', garden.garden_id, 'eyebrow'), node('h2', garden.garden_name || 'Garden record'));
    var headerRow = node('div', null, 'garden-header-row'), tags = node('div', null, 'tag-row');
    var preferenceBadge = badge(preferenceLabel(workflow.seasonal_preference), ['paused', 'opted_out'].indexOf(workflow.seasonal_preference) !== -1 ? 'quiet' : ''); preferenceBadge.id = 'selectedPreference';
    tags.append(badge(garden.stage === 'provisional' ? 'Provisional' : (garden.verification_label || 'Published record')), preferenceBadge);
    headerRow.append(tags, button('Refresh garden', 'secondary', refreshCurrent)); header.append(headerRow);
    var links = node('div', null, 'garden-header-links'); if (garden.profile_url) links.append(link('Open garden profile ↗', garden.profile_url));
    if (garden.stage === 'published') links.append(link('Open assessment ↗', '/assess.html'));
    if (garden.suburb) links.append(node('span', garden.suburb, 'helper')); header.append(links); host.append(header);
    if (data.warnings && data.warnings.length) { var warnings = node('div', null, 'warnings'); warningBox(warnings, data.warnings); host.append(warnings); }
    var columns = node('div', null, 'detail-columns'), main = node('div', null, 'detail-main'), aside = node('aside', null, 'detail-aside');
    main.append(renderPhotos(data, selected), renderContributions(data, selected));
    aside.append(renderWorkflow(garden, selected), renderContext(garden), renderContacts(data, selected));
    columns.append(main, aside); host.append(columns);
  }
  function renderContext(garden) {
    var box = panel('Steward and access'), facts = node('dl', null, 'detail-facts'), claim = garden.claim || {};
    recordFact(facts, 'Steward', garden.steward_name);
    var email = garden.steward_email;
    if (email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) { var a = node('a', email); a.href = 'mailto:' + encodeURIComponent(email); recordFact(facts, 'Email', a); }
    else recordFact(facts, 'Email', email);
    recordFact(facts, 'Profile access', ({ unknown: 'No access event found', link_requested: 'Sign-in link requested', claimed: 'Profile access confirmed' })[claim.status] || 'Not recorded');
    if (claim.last_requested_at) recordFact(facts, 'Latest link request', dateLabel(claim.last_requested_at, true));
    if (claim.first_session_at) recordFact(facts, 'Earliest retained confirmed access', dateLabel(claim.first_session_at, true));
    if (claim.last_session_at) recordFact(facts, 'Latest recorded session', dateLabel(claim.last_session_at, true));
    if (claim.used_link_found && !claim.first_session_at) recordFact(facts, 'Claim evidence', 'A used link is recorded; its use time was not stored.');
    box.append(facts); return box;
  }
  function renderWorkflow(garden, selected) {
    var workflow = garden.workflow || {}, revision = Number(workflow.revision || 0);
    var box = panel('Next conversation', 'Keep one clear next step, with someone responsible for it.', 'workflow-panel');
    var form = node('form'); form.id = 'workflowForm';
    field(form, 'Studio owner', 'owner', 'text', workflow.owner).maxLength = 100;
    field(form, 'Waiting on', 'waiting_on', 'select', workflow.waiting_on || 'none', [['none', 'No one / not set'], ['studio', 'Studio'], ['steward', 'Steward']]);
    field(form, 'Next action', 'next_action', 'textarea', workflow.next_action).maxLength = 1000;
    field(form, 'Follow up on', 'follow_up_on', 'date', workflow.follow_up_on);
    field(form, 'Contact preference', 'seasonal_preference', 'select', workflow.seasonal_preference || 'unknown', [['unknown', 'Unknown — check first'], ['wanted', 'Seasonal notes wanted'], ['paused', 'Seasonal notes paused'], ['opted_out', 'Opted out']]);
    field(form, 'Preference source', 'preference_source', 'text', workflow.preference_source).maxLength = 500;
    field(form, 'Private studio notes', 'notes', 'textarea', workflow.notes).maxLength = 4000;
    var notice = node('p', 'A follow-up date is a studio reminder. It does not schedule or send an email.', 'helper');
    var submit = node('button', 'Save follow-up', 'form-submit'); submit.type = 'submit'; var message = node('p', '', 'status'); message.setAttribute('role', 'status');
    form.append(notice, submit, message); formDirty(form);
    form.addEventListener('submit', function (event) {
      event.preventDefault(); if (!current(selected)) return;
      var values = {}; ['owner', 'waiting_on', 'next_action', 'follow_up_on', 'seasonal_preference', 'preference_source', 'notes'].forEach(function (key) { values[key] = form.elements[key].value.trim(); });
      var restore = disableControls(form); status(message, 'Saving follow-up…');
      request('save_workflow', { garden_id: selected.gardenId, expected_revision: revision, workflow: values }).then(function (result) {
        if (!current(selected)) throw cancelled(); revision = Number(result.workflow.revision || 0); state.detail.garden.workflow = result.workflow; form.dataset.dirty = 'false'; status(message, 'Follow-up saved.');
        if ($('selectedPreference')) { $('selectedPreference').textContent = preferenceLabel(result.workflow.seasonal_preference); $('selectedPreference').classList.toggle('quiet', ['paused', 'opted_out'].indexOf(result.workflow.seasonal_preference) !== -1); }
        refreshSummary();
      }).catch(function (error) { saveError(message, error, selected); }).finally(function () { if (current(selected)) restore(); });
    }); box.append(form); return box;
  }
  function renderContributions(data, selected) {
    var box = panel('What has been added', 'Mark each contribution as seen, reviewed and steward informed. These are studio handling steps.');
    box.append(node('p', '“Not yet seen” means no studio acknowledgement is recorded here; it does not mean the evidence arrived today.', 'helper'));
    var list = node('div');
    data.items.slice().sort(function (a, b) { return String(b.received_at || '').localeCompare(String(a.received_at || '')); }).forEach(function (item) { list.append(renderItem(item, selected)); });
    if (!data.items.length) list.append(node('p', data.warnings && data.warnings.length ? 'No contributions were returned by the sources that loaded. Check the warnings above before treating this as a complete record.' : 'No steward contributions or imported evidence are recorded in the connected sources yet.', 'no-results'));
    box.append(list); return box;
  }
  function renderItem(item, selected) {
    var article = node('article', null, 'contribution'), review = item.review || {}, revision = Number(review.revision || 0);
    var source = [item.source || item.type || 'Contribution', item.received_at ? 'Received ' + dateLabel(item.received_at, true) : 'Received date not recorded'];
    if (item.observed_at) source.push('Observed ' + dateLabel(item.observed_at));
    article.append(node('div', source.join(' · '), 'source-line'), node('h4', item.title || 'Garden contribution'));
    if (item.body) article.append(node('p', item.body, 'contribution-body'));
    var tags = node('div', null, 'tag-row'); if (item.needs_review) tags.append(badge('Needs review', 'attention')); if (item.source_review_status) tags.append(badge('Source: ' + item.source_review_status)); if (!review.seen_at) tags.append(badge('Not yet seen')); if (tags.childNodes.length) article.append(tags);
    if (item.source_url) { var sourceLink = link('Open source ↗', item.source_url); sourceLink.className = 'helper'; article.append(sourceLink); }
    var reviewText = []; if (review.seen_at) reviewText.push('Seen ' + dateLabel(review.seen_at)); if (review.reviewed_at) reviewText.push('Reviewed ' + dateLabel(review.reviewed_at)); if (review.informed_at) reviewText.push('Steward informed ' + dateLabel(review.informed_at));
    if (reviewText.length) article.append(node('p', reviewText.join(' · '), 'review-status'));
    var actions = node('div', null, 'contribution-actions'), message = node('p', '', 'status'); message.setAttribute('role', 'status');
    var form = node('form'); form.id = 'review-' + String(item.item_id).replace(/[^A-Za-z0-9_-]/g, '');
    var details = node('details', null, 'review-note'), summary = node('summary', review.note ? 'Review note' : 'Add a review note'), note = node('textarea'); note.name = 'note'; note.maxLength = 2000; note.value = review.note || ''; note.setAttribute('aria-label', 'Review note for ' + (item.title || 'contribution')); details.append(summary, note);
    var noteSave = node('button', 'Save note', 'secondary'); noteSave.type = 'submit'; details.append(noteSave); form.append(details); formDirty(form);
    function update(patch) {
      if (!current(selected)) return;
      var flags = { seen: !!review.seen_at, reviewed: !!review.reviewed_at, informed: !!review.informed_at, note: note.value.trim() };
      Object.assign(flags, patch); var restore = disableControls(article); status(message, 'Saving…');
      request('review_item', { garden_id: selected.gardenId, item_id: item.item_id, expected_revision: revision, review: flags }).then(function (result) {
        if (!current(selected)) throw cancelled(); item.review = result.review; if (result.review.reviewed_at) item.needs_review = false; form.dataset.dirty = 'false';
        article.replaceWith(renderItem(item, selected)); refreshSummary();
      }).catch(function (error) { saveError(message, error, selected); }).finally(function () { if (current(selected)) restore(); });
    }
    [['seen', 'Mark seen', 'Seen', review.seen_at], ['reviewed', 'Mark reviewed', 'Reviewed', review.reviewed_at], ['informed', 'Steward informed', 'Informed', review.informed_at]].forEach(function (entry) {
      var b = button(entry[3] ? entry[2] + ' ✓' : entry[1], 'secondary' + (entry[3] ? ' done' : ''), function () { var patch = {}; patch[entry[0]] = true; update(patch); });
      if (entry[3]) b.disabled = true;
      actions.append(b);
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); update({}); }); article.append(actions, form, message); return article;
  }
  function loadPhoto(photo, selected) {
    var key = selected.gardenId + ':' + photo.photo_id;
    if (photo.public_url) { var publicUrl = publicPhotoUrl(photo.public_url); return publicUrl ? Promise.resolve(publicUrl) : Promise.reject(new Error('The published photograph URL is not valid.')); }
    if (state.blobs.has(key)) return Promise.resolve(state.blobs.get(key));
    if (state.photoLoads.has(key)) return state.photoLoads.get(key);
    var promise = request('photo', { garden_id: selected.gardenId, photo_id: photo.photo_id }).then(function (response) {
      if (!current(selected)) throw cancelled(); var parsed = photoData(response.data_url), binary = atob(parsed.base64), bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([bytes], { type: parsed.mime })); state.blobs.set(key, url); return url;
    }).finally(function () { if (state.photoLoads.get(key) === promise) state.photoLoads.delete(key); }); state.photoLoads.set(key, promise); return promise;
  }
  function openPhoto(photo, url, selected) {
    if (!current(selected)) return;
    $('photoDialogTitle').textContent = photo.name || 'Garden photograph'; $('fullPhoto').src = url; $('fullPhoto').alt = photo.name || 'Private garden photograph';
    $('fullPhotoCaption').textContent = [photo.source || 'Private evidence', photo.received_at ? 'Received ' + dateLabel(photo.received_at) : 'Received date not recorded'].join(' · ');
    $('photoDialog').showModal();
  }
  function renderPhotos(data, selected) {
    var box = panel('Photographs', 'Private evidence from the garden’s submission and studio uploads. Viewing here does not publish it.');
    var grid = node('div', null, 'photo-grid'), loaders = [], loadRow = node('div', null, 'photo-action');
    var loadAll = button('Load photographs', 'secondary', function () {
      loadAll.disabled = true; var cursor = 0;
      function worker() { if (!current(selected) || cursor >= loaders.length) return Promise.resolve(); var next = loaders[cursor++]; return next().then(worker); }
      Promise.all([worker(), worker(), worker()]).finally(function () { if (current(selected)) { loadAll.disabled = false; loadAll.textContent = 'Load photographs'; } });
    });
    var connectedCount = data.photos.filter(function (photo) { return photo.available !== false; }).length;
    var heldCount = data.photos.length - connectedCount;
    var countText = connectedCount + ' viewable photograph' + (connectedCount === 1 ? '' : 's');
    if (heldCount) countText += ' · ' + heldCount + ' file' + (heldCount === 1 ? '' : 's') + ' to connect';
    loadRow.append(node('span', countText, 'helper')); if (connectedCount) loadRow.append(loadAll); box.append(loadRow);
    data.photos.forEach(function (photo) {
      var figure = node('figure', null, 'photo-card'), preview = node('div', null, 'photo-preview'), caption = node('figcaption');
      caption.append(node('strong', photo.name || 'Garden photograph'), node('span', [photo.source || 'Private evidence', photo.received_at ? 'Received ' + dateLabel(photo.received_at) : 'Received date not recorded'].join(' · '), 'helper'));
      if (photo.caption) caption.append(node('p', photo.caption, 'helper'));
      if (photo.drive_url) caption.append(document.createTextNode(' '), link('Open in Drive ↗', photo.drive_url));
      var load = button('View photograph', 'secondary');
      function show() {
        if (!current(selected)) return Promise.resolve(); load.disabled = true; load.textContent = 'Loading…';
        return loadPhoto(photo, selected).then(function (url) {
          if (!current(selected)) throw cancelled(); var image = node('img'); image.src = url; image.alt = photo.name || 'Private garden photograph'; image.tabIndex = 0; image.setAttribute('role', 'button'); image.setAttribute('aria-label', 'Enlarge ' + (photo.name || 'garden photograph'));
          image.addEventListener('click', function () { openPhoto(photo, url, selected); }); image.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openPhoto(photo, url, selected); } });
          image.addEventListener('error', function () { if (current(selected)) preview.replaceChildren(node('p', 'The image could not be displayed. Open its source or try refreshing the garden.')); });
          preview.replaceChildren(image);
        }).catch(function (error) { if (ignored(error) || !current(selected)) return; preview.replaceChildren(node('p', error.message), load); load.disabled = false; load.textContent = 'Try again'; });
      }
      load.addEventListener('click', show);
      if (photo.available === false) preview.append(node('p', 'File not connected. Add the original below, or open its source link.'));
      else { preview.append(load); loaders.push(show); }
      figure.append(preview, caption); grid.append(figure);
    });
    if (!data.photos.length) box.append(node('p', data.warnings && data.warnings.length ? 'No photographs were returned by the sources that loaded. Check the warnings above.' : 'No photographs are connected to this inbox yet. Photos held in email or local studio files can be added below.', 'no-results'));
    else box.append(grid);
    box.append(renderUpload(selected)); return box;
  }
  function requestId() { return root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'request-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); }
  function readFile(file) { return new Promise(function (resolve, reject) { var reader = new FileReader(); reader.onload = function () { resolve(reader.result); }; reader.onerror = function () { reject(new Error('Could not read ' + file.name)); }; reader.readAsDataURL(file); }); }
  function renderUpload(selected) {
    var details = node('details', null, 'upload-toggle'); details.append(node('summary', 'Add photographs from email or studio files'));
    var form = node('form'); form.id = 'uploadEvidenceForm';
    var files = field(form, 'Photographs', 'files', 'file'); files.multiple = true; files.accept = 'image/jpeg,image/png,image/webp'; files.required = true;
    field(form, 'Date originally received', 'received_at', 'date', today()).required = true;
    field(form, 'Source', 'source', 'select', 'email', [['email', 'Steward email'], ['studio', 'Studio files'], ['steward', 'Steward contribution']]);
    field(form, 'Context or caption', 'caption', 'textarea', '').maxLength = 2000;
    form.append(node('p', 'JPEG, PNG or WebP, up to 4 MB each. Originals are stored privately. The received date preserves when the evidence first reached the studio.', 'helper'));
    var submit = node('button', 'Add private photographs', 'form-submit'); submit.type = 'submit'; var message = node('p', '', 'status'); message.setAttribute('role', 'status'); form.append(submit, message); formDirty(form);
    var jobs = new Map();
    form.addEventListener('submit', function (event) {
      event.preventDefault(); if (!current(selected)) return;
      var list = Array.from(files.files || []), invalid = list.find(function (file) { return !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_PHOTO_BYTES || !file.size; });
      if (invalid) { status(message, invalid.name + ' must be a JPEG, PNG or WebP of no more than 4 MB.', true); return; }
      if (!list.length) return;
      var restore = disableControls(form), count = 0;
      var values = { received_at: form.elements.received_at.value, source: form.elements.source.value, caption: form.elements.caption.value.trim() };
      var chain = Promise.resolve();
      list.forEach(function (file) {
        chain = chain.then(function () {
          if (!current(selected)) throw cancelled(); status(message, 'Adding photograph ' + (count + 1) + ' of ' + list.length + '…');
          var key = [file.name, file.size, file.lastModified, values.received_at, values.source].join(':'); if (!jobs.has(key)) jobs.set(key, requestId());
          return readFile(file).then(function (dataUrl) { if (!current(selected)) throw cancelled(); return request('upload_evidence', Object.assign({}, values, { garden_id: selected.gardenId, request_id: jobs.get(key), filename: file.name, data_url: dataUrl })); }).then(function () { count++; });
        });
      });
      chain.then(function () {
        if (!current(selected)) throw cancelled(); form.dataset.dirty = 'false'; files.value = ''; status(message, count + ' photograph' + (count === 1 ? '' : 's') + ' added privately. Refresh this garden to view them.'); refreshSummary();
        message.append(document.createTextNode(' '), button('Refresh garden', 'secondary', refreshCurrent));
      }).catch(function (error) { if (ignored(error) || !current(selected)) return; status(message, count + ' saved before the upload stopped. ' + error.message + ' Retry to continue; already-saved photographs will not be duplicated.', true); }).finally(function () { if (current(selected)) restore(); });
    }); details.append(form); return details;
  }
  function renderContacts(data, selected) {
    var box = panel('Contact history', 'A record of conversations that have already happened.'), history = node('div');
    function renderHistory() {
      history.replaceChildren(); var entries = (data.contacts || []).slice().sort(function (a, b) { return String(b.occurred_at).localeCompare(String(a.occurred_at)); });
      entries.forEach(function (entry) { var card = node('article', null, 'contact-entry'); card.append(node('span', [dateLabel(entry.occurred_at, true), entry.direction === 'inbound' ? 'Received' : 'Sent / made', entry.channel].filter(Boolean).join(' · '), 'helper'), node('p', entry.summary)); if (entry.source_url) card.append(link('Open correspondence ↗', entry.source_url)); history.append(card); });
      if (!entries.length) history.append(node('p', 'No conversations have been logged here yet. Existing emails are not imported automatically.', 'helper'));
    }
    renderHistory(); box.append(history);
    var details = node('details', null, 'contact-toggle'); details.append(node('summary', 'Log a conversation'));
    var form = node('form'); form.id = 'contactLogForm';
    field(form, 'Date', 'occurred_at', 'date', today()).required = true;
    field(form, 'Direction', 'direction', 'select', 'outbound', [['outbound', 'We contacted the steward'], ['inbound', 'The steward contacted us']]);
    field(form, 'Channel', 'channel', 'select', 'email', [['email', 'Email'], ['phone', 'Phone'], ['visit', 'Visit'], ['other', 'Other']]);
    field(form, 'What happened', 'summary', 'textarea').required = true; form.elements.summary.maxLength = 2000;
    field(form, 'Correspondence link (optional)', 'source_url', 'url').maxLength = 1000;
    form.append(node('p', 'This records a completed contact. It does not send a message or mark evidence as reviewed.', 'helper'));
    var submit = node('button', 'Save contact record', 'form-submit'); submit.type = 'submit'; var message = node('p', '', 'status'); message.setAttribute('role', 'status'); form.append(submit, message); formDirty(form);
    var pendingId = '', pendingFingerprint = '';
    form.addEventListener('submit', function (event) {
      event.preventDefault(); if (!current(selected)) return;
      var contact = {}; ['occurred_at', 'direction', 'channel', 'summary', 'source_url'].forEach(function (key) { contact[key] = form.elements[key].value.trim(); });
      if (contact.source_url && !safeUrl(contact.source_url)) { status(message, 'Use an https link to the correspondence.', true); return; }
      var fingerprint = JSON.stringify(contact); if (!pendingId || pendingFingerprint !== fingerprint) { pendingId = requestId(); pendingFingerprint = fingerprint; }
      var restore = disableControls(form); status(message, 'Saving contact record…');
      request('log_contact', { garden_id: selected.gardenId, request_id: pendingId, contact: contact }).then(function (result) {
        if (!current(selected)) throw cancelled(); data.contacts = data.contacts || [];
        if (result.contact && !data.contacts.some(function (entry) { return entry.contact_id === result.contact.contact_id; })) data.contacts.push(result.contact);
        renderHistory(); form.dataset.dirty = 'false'; form.elements.summary.value = ''; form.elements.source_url.value = ''; pendingId = ''; status(message, 'Contact recorded. No message was sent.'); refreshSummary();
      }).catch(function (error) { saveError(message, error, selected); }).finally(function () { if (current(selected)) restore(); });
    }); details.append(form); box.append(details); return box;
  }
  function setTheme(theme) { document.documentElement.classList.toggle('light', theme === 'light'); document.documentElement.classList.toggle('dark', theme !== 'light'); $('themeToggle').textContent = theme === 'light' ? 'Understory' : 'Canopy'; $('themeToggle').setAttribute('aria-label', 'Current theme: ' + (theme === 'light' ? 'Understory. Switch to Canopy.' : 'Canopy. Switch to Understory.')); }
  function unlock(key) {
    state.session++; state.token = key.trim(); var session = state.session;
    $('unlockButton').disabled = true; status($('accessStatus'), 'Checking admin access…');
    return loadOverview().then(function () {
      if (session !== state.session) throw cancelled();
      try { sessionStorage.setItem(SESSION_KEY, state.token); sessionStorage.removeItem('er_steward_admin_locked'); } catch (e) {}
      $('adminKey').value = ''; $('accessPanel').hidden = true; $('inboxApp').hidden = false; $('signOut').hidden = false; status($('accessStatus'), '');
      var requested = new URLSearchParams(location.search).get('garden');
      if (requested && state.gardens.some(function (g) { return g.garden_id === requested; })) selectGarden(requested);
    }).catch(function (error) { if (ignored(error) || session !== state.session) return; state.token = ''; removeSession(); state.gardens = []; status($('accessStatus'), error.message, true); })
      .finally(function () { if (session === state.session || !state.token) $('unlockButton').disabled = false; });
  }
  var theme = 'dark'; try { theme = localStorage.getItem('reg_mode') || localStorage.getItem('reg-theme') || 'dark'; } catch (e) {} setTheme(theme);
  $('themeToggle').addEventListener('click', function () { var next = document.documentElement.classList.contains('light') ? 'dark' : 'light'; setTheme(next); try { localStorage.setItem('reg_mode', next); } catch (e) {} });
  $('accessForm').addEventListener('submit', function (event) { event.preventDefault(); if ($('adminKey').value.trim()) unlock($('adminKey').value); });
  $('signOut').addEventListener('click', function () { if (unsaved() && !root.confirm('Lock the inbox and discard unsaved changes?')) return; lock(); $('adminKey').focus(); });
  $('refreshInbox').addEventListener('click', function () { loadOverview().catch(function () {}); });
  $('queueFilter').addEventListener('change', renderList); $('gardenSearch').addEventListener('input', renderList);
  document.querySelectorAll('[data-summary]').forEach(function (element) { element.addEventListener('click', function () { setFilter(element.dataset.summary); }); });
  $('closePhoto').addEventListener('click', function () { $('photoDialog').close(); });
  $('photoDialog').addEventListener('close', function () { $('fullPhoto').removeAttribute('src'); });
  root.addEventListener('beforeunload', function (event) { if (state.token && unsaved()) { event.preventDefault(); event.returnValue = ''; } });
  var saved = ''; try { if (sessionStorage.getItem('er_steward_admin_locked') !== '1') saved = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem('er_admin_token') || localStorage.getItem('er-admin-token') || ''; } catch (e) {}
  if (saved) unlock(saved);
})(typeof window !== 'undefined' ? window : globalThis);
