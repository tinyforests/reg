/**
 * reg-establishment.js
 * Ecological Registry — shared profile sections: verification disclosure and
 * Establishment (how a garden is growing in over time).
 *
 * SINGLE SOURCE OF TRUTH, same pattern as reg-spatial.js. Any profile that
 * loads this script and calls renderEstablishment(R) gets:
 *
 *   1. (Removed 29 Nov 2026: the per-profile self-verified notice. How each
 *      garden was verified is shown by its verification label, and
 *      self-verification is explained on /how-it-works.html#verification.)
 *   2. An Establishment section (before #species) when the record carries an
 *      `establishment` block: planting, density, survival, layer cover,
 *      self-sown indigenous seedlings and the field checks, over time.
 *
 * Display only. Nothing here changes the ecological score (method v1).
 * Rules: /docs/establishment-and-measurement.md · public: /how-it-works.html
 */
(function (root) {
  'use strict';

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---- 2. Newly planted --------------------------------------------- */

  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  // "Nov 2026" or "2026-11" -> Date (first of month), else null.
  function parseMonth(s) {
    var m = String(s || '').trim().match(/^(\d{4})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, 1);
    m = String(s || '').trim().match(/^([A-Za-z]{3})[a-z]*\s+(\d{4})$/);
    if (m && MONTHS[m[1].toLowerCase()] != null) return new Date(+m[2], MONTHS[m[1].toLowerCase()], 1);
    return null;
  }

  // Newly planted = flagged at enrolment and planted within the last 12 months.
  // After 12 months the tag drops away on its own; the establishment record stays.
  function isNewlyPlanted(R, now) {
    var E = R.establishment;
    if (!E || !E.newly_planted) return false;
    var d = parseMonth(E.planted_date);
    if (!d) return true;
    var months = ((now || new Date()).getFullYear() - d.getFullYear()) * 12 + ((now || new Date()).getMonth() - d.getMonth());
    return months < 12;
  }

  function renderNewlyPlanted(R) {
    var tags = el('heroTags');
    if (!tags || el('newlyPlantedTag') || !isNewlyPlanted(R)) return;
    var E = R.establishment;
    var a = document.createElement('a');
    a.id = 'newlyPlantedTag';
    a.href = '#establishment';
    a.className = 'text-xs border px-3 py-1.5 font-medium';
    a.style.borderColor = '#7a9e5f';
    a.style.color = '#7a9e5f';
    a.textContent = 'Newly planted' + (E.planted_date ? ' · ' + E.planted_date : '') + ' · baseline score';
    tags.appendChild(document.createTextNode(' '));
    tags.appendChild(a);
  }

  /* ---- 3. Establishment section ------------------------------------ */

  var LAYERS = [['canopy', 'Canopy'], ['shrub', 'Shrub'], ['ground', 'Groundcover'], ['bare', 'Bare or mulch only']];

  function pct(n) { return (n == null) ? '—' : Math.round(n) + '%'; }

  function bar(label, v) {
    var w = (v == null) ? 0 : Math.max(0, Math.min(100, v));
    return '<div class="mb-3"><div class="flex justify-between text-xs mb-1"><span>' + esc(label) +
      '</span><span class="font-mono">' + pct(v) + '</span></div>' +
      '<div style="height:6px;background:rgba(122,158,95,.18)"><div style="height:6px;width:' + w +
      '%;background:#7a9e5f"></div></div></div>';
  }

  function checksDone(obj) {
    if (!obj) return null;
    var keys = Object.keys(obj), yes = 0, known = 0;
    keys.forEach(function (k) { if (obj[k] === true) { yes++; known++; } else if (obj[k] === false) known++; });
    return { yes: yes, known: known, total: keys.length };
  }

  /* ---- 3. Wildlife records ------------------------------------------
   * Lists dated sightings (hand-entered or imported from iNaturalist by
   * scripts/inat_sightings.py). Only identified, verified sightings score;
   * the rest are shown as awaiting ID. No locations or observer names. */
  function renderWildlife(R) {
    var all = ((R.habitat || {}).fauna_sightings || []).filter(function (s) { return s && s.species; });
    if (!all.length || el('wildlife')) return;
    var species = el('species');
    if (!species || !species.parentNode) return;
    var verified = all.filter(function (s) { return s.verified; });
    var pending = all.length - verified.length;
    var src = (R.fauna_sources || {}).inaturalist;
    var shown = verified.slice(0, 12).map(function (s) {
      var name = esc(s.species);
      if (s.url && /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/.test(s.url)) {
        name = '<a href="' + esc(s.url) + '" target="_blank" rel="noopener" class="underline">' + name + '</a>';
      }
      return '<tr class="border-t border-rl dark:border-rdl"><td class="py-2 pr-4 font-mono text-xs whitespace-nowrap">' +
        esc(s.date || '') + '</td><td class="py-2 pr-4 text-sm">' + name + '</td><td class="py-2 text-xs opacity-60">' +
        esc(s.group || '') + '</td></tr>';
    }).join('');
    var html =
      '<section id="wildlife" class="stagger">' +
        '<div class="section-label mb-1">Wildlife records</div>' +
        '<h2 class="font-serif text-4xl mb-3">Who uses the garden</h2>' +
        '<p class="text-sm opacity-70 mb-6 max-w-2xl">' + verified.length + ' identified ' +
          (verified.length === 1 ? 'sighting' : 'sightings') +
          (pending ? ', and ' + pending + ' awaiting identification, which do not count yet' : '') + '.' +
          (src ? ' Records from iNaturalist, last updated ' + esc(src.last_synced) + '.' : '') +
          ' <a href="/how-it-works.html" class="underline">How sightings are checked</a></p>' +
        (shown ? '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-6 overflow-x-auto mb-6">' +
          '<table class="w-full text-left"><thead><tr class="section-label"><th class="pb-2 pr-4 font-normal">Date</th>' +
          '<th class="pb-2 pr-4 font-normal">Species</th><th class="pb-2 font-normal">Group</th></tr></thead><tbody>' +
          shown + '</tbody></table>' +
          (verified.length > 12 ? '<div class="text-xs opacity-60 mt-3">Showing the 12 most recent of ' + verified.length + '.</div>' : '') +
          '</div>' : '') +
      '</section>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) species.parentNode.insertBefore(wrap.firstChild, species);
  }

  /* ---- 4. Garden links ----------------------------------------------
   * Nothing links off-site. An approved Instagram handle (record.links.instagram)
   * only credits the hero photographs. Steward (signed in): a small form to suggest the
   * garden's Instagram and their iNaturalist username (kept private, used to
   * import sightings). Suggestions go to the Steward Links sheet for review. */
  var HANDLE = /^[A-Za-z0-9._]{1,30}$/;

  function renderLinks(R) {
    // No outbound Instagram tag: visitors stay on the Registry. The handle
    // (record.links.instagram) only credits the photographs shown in the hero.
    renderLinkForm(R);
  }

  function renderLinkForm(R) {
    if (el('gardenLinksForm')) return;
    var st = (typeof getSteward === 'function') ? getSteward(R.garden_id) : null;
    var ep = (typeof RegEndpoint !== 'undefined') ? RegEndpoint : '';
    var admin = false;
    try { admin = !!localStorage.getItem('er_admin_token'); } catch (e) {}
    var preview = !(st && st.session_token);              // admin sees the panel as a preview
    if ((preview && !admin) || !ep) return;               // signed-in stewards (or admin preview) only
    var PREVIEW_MSG = 'Admin preview: this works once the steward is signed in.';
    var species = el('species');
    if (!species || !species.parentNode) return;
    var ig = (R.links || {}).instagram || '';
    var html =
      '<section id="gardenLinksForm" class="stagger">' +
        '<div class="section-label mb-1">' + (preview ? 'Admin preview · what a signed-in steward sees' : 'Steward · only you see this') + '</div>' +
        '<h2 class="font-serif text-3xl mb-3">Your garden online</h2>' +
        '<div class="grid md:grid-cols-2 gap-4 mb-6">' +
          field('igIn', 'Garden Instagram', ig ? '@' + ig : '', '@yourgarden',
                'With your OK, a few of its photographs are shown on this page.', 'instagram') +
          field('inatIn', 'Your iNaturalist username', '', 'username',
                'Kept private. Your sightings at the garden are brought into this record each night.', 'inaturalist') +
        '</div>' +
        '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-5 mb-6">' +
          '<div class="section-label mb-2">Seen something in the garden?</div>' +
          '<p class="text-sm mb-3">Record it on iNaturalist from the garden. Once the community confirms the ID ' +
          '(research grade), it appears on this page within a day as a dated sighting and counts toward the score: ' +
          'three or more confirmed sightings add up to 6 points and the Fauna Record badge.</p>' +
          '<a class="text-xs border border-rl dark:border-rdl px-3 py-1.5 inline-block" target="_blank" rel="noopener" ' +
          'href="https://www.inaturalist.org/observations/upload">Record a sighting on iNaturalist</a>' +
          '<div class="text-xs opacity-60 mt-2">Add your iNaturalist username above first, so we know which sightings are yours.</div>' +
        '</div>' +
        '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-5 mb-6" id="signOrder">' +
          '<div class="section-label mb-2">A sign for your garden</div>' +
          '<p class="text-sm mb-4">A printed Registry sign with the garden\'s name, score and level, and a code that opens this page, ' +
          'so anyone walking past can see what the garden is and what lives in it. Made in our studio.</p>' +
          '<div class="grid md:grid-cols-2 gap-3 mb-4">' +
            signOpt('laminated', 'Laminated sign', '$15', 'Light and simple; good for a fence or gate.', true) +
            signOpt('foam', 'Foam board sign', '$88', 'Sturdier and longer-lasting outdoors.', false) +
          '</div>' +
          '<div class="flex flex-wrap gap-3 items-end mb-3">' +
            '<label class="text-xs">Quantity<br><select id="signQty" class="border border-rl dark:border-rdl bg-transparent px-2 py-1.5 text-sm">' +
              '<option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>' +
            '<label class="text-xs">Delivery<br><select id="signDelivery" class="border border-rl dark:border-rdl bg-transparent px-2 py-1.5 text-sm">' +
              '<option value="pickup">Collect from our Hawthorn studio</option><option value="post">Post it to me</option></select></label>' +
          '</div>' +
          '<input id="signNote" maxlength="500" placeholder="Anything we should know (optional)" ' +
            'class="w-full border border-rl dark:border-rdl bg-transparent px-3 py-2 text-sm mb-3" autocomplete="off">' +
          '<button type="button" id="signOrderBtn" class="text-xs border border-rl dark:border-rdl px-3 py-1.5">Order sign</button>' +
          '<div class="text-xs opacity-60 mt-2" id="signOrderMsg">Nothing is charged now. We will confirm the details and send an invoice. ' +
          'On public land, the land manager\'s permission is needed before a sign goes up.</div>' +
        '</div>' +
      '</section>';
    function signOpt(v, label, price, help, checked) {
      return '<label class="border border-rl dark:border-rdl p-3 flex gap-3 cursor-pointer">' +
        '<input type="radio" name="signType" value="' + v + '"' + (checked ? ' checked' : '') + '>' +
        '<span><span class="text-sm">' + esc(label) + ' · ' + esc(price) + '</span><br>' +
        '<span class="text-xs opacity-60">' + esc(help) + '</span></span></label>';
    }
    function field(id, label, value, ph, help, kind) {
      return '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-5">' +
        '<label class="section-label mb-2 block" for="' + id + '">' + esc(label) + '</label>' +
        '<div class="flex gap-2"><input id="' + id + '" value="' + esc(value) + '" placeholder="' + esc(ph) +
        '" class="flex-1 border border-rl dark:border-rdl bg-transparent px-3 py-2 text-sm" autocomplete="off">' +
        '<button type="button" data-kind="' + kind + '" data-for="' + id + '" class="text-xs border border-rl dark:border-rdl px-3">Send</button></div>' +
        '<div class="text-xs opacity-60 mt-2" id="' + id + 'Msg">' + esc(help) + '</div></div>';
    }
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) species.parentNode.insertBefore(wrap.firstChild, species);
    var btns = document.querySelectorAll ? document.querySelectorAll('#gardenLinksForm button[data-kind]') : [];
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener('click', function () {
        var input = el(b.getAttribute('data-for')), msg = el(b.getAttribute('data-for') + 'Msg');
        var v = (input && input.value || '').trim();
        if (!v) return;
        if (preview) { if (msg) msg.textContent = PREVIEW_MSG; return; }
        b.disabled = true; if (msg) msg.textContent = 'Sending…';
        fetch(ep + '?action=suggest_garden_link&garden_id=' + encodeURIComponent(R.garden_id) +
              '&session_token=' + encodeURIComponent(st.session_token) +
              '&kind=' + encodeURIComponent(b.getAttribute('data-kind')) + '&value=' + encodeURIComponent(v))
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (msg) msg.textContent = d && d.ok
              ? (b.getAttribute('data-kind') === 'instagram'
                  ? 'Thank you. It will appear here once we have checked it.'
                  : 'Thank you. We will bring your sightings in and let you know.')
              : ((d && d.error) || 'Something went wrong; please try again.');
          })
          .catch(function () { if (msg) msg.textContent = 'Could not reach the Registry; please try again.'; })
          .then(function () { b.disabled = false; });
      });
    });
    var ob = el('signOrderBtn');
    if (ob) ob.addEventListener('click', function () {
      var msg = el('signOrderMsg');
      var picked = document.querySelector ? document.querySelector('input[name="signType"]:checked') : null;
      var type = picked ? picked.value : 'laminated';
      var qty = (el('signQty') || {}).value || '1';
      var delivery = (el('signDelivery') || {}).value || 'pickup';
      var note = ((el('signNote') || {}).value || '').trim();
      if (preview) { if (msg) msg.textContent = PREVIEW_MSG; return; }
      ob.disabled = true; if (msg) msg.textContent = 'Sending your order…';
      fetch(ep + '?action=order_sign&garden_id=' + encodeURIComponent(R.garden_id) +
            '&session_token=' + encodeURIComponent(st.session_token) +
            '&type=' + encodeURIComponent(type) + '&qty=' + encodeURIComponent(qty) +
            '&delivery=' + encodeURIComponent(delivery) + '&note=' + encodeURIComponent(note))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.ok) {
            if (msg) msg.textContent = 'Thank you. Your order (' + d.order_id + ', $' + d.total +
              ') is with us; we will email to confirm and invoice. Nothing has been charged.';
          } else {
            if (msg) msg.textContent = (d && d.error) || 'Something went wrong; please try again.';
            ob.disabled = false;
          }
        })
        .catch(function () { if (msg) msg.textContent = 'Could not reach the Registry; please try again.'; ob.disabled = false; });
    });
  }

  /* ---- 5. Garden photographs ----------------------------------------
   * Up to four photographs in the hero box, under Steward and Registry ID.
   * Shown only when the steward has consented
   * (evidence.public_photo_consent === true). Images are hosted with the
   * Registry (record.public_photos[].src, a site-relative path), never
   * hot-linked from Instagram. Nothing links off-site: a tile opens the
   * photograph larger on this page. The credit names the garden's Instagram
   * handle (record.links.instagram) as plain text. */
  var SRC = /^\/?(gardens|images)\/[A-Za-z0-9._\/-]+\.(jpe?g|png|webp)$/i;

  function renderGardenPhotos(R) {
    if (el('gardenPhotos')) return;
    var ev = R.evidence || {};
    var photos = (R.public_photos || []).filter(function (p) { return p && SRC.test(p.src || ''); }).slice(0, 4);
    if (ev.public_photo_consent !== true || !photos.length) return;
    var idEl = el('heroId');
    var grid = idEl && idEl.closest ? idEl.closest('.grid') : null;
    if (!grid || !grid.parentNode) return;
    var ig = (R.links || {}).instagram;
    var cells = photos.map(function (p, i) {
      var src = p.src.charAt(0) === '/' ? p.src : '/' + p.src;
      return '<button type="button" data-photo="' + i + '" class="block p-0 border-0 bg-transparent cursor-zoom-in">' +
        '<img src="' + esc(src) + '" alt="' + esc(p.alt || '') + '" loading="lazy" ' +
        'class="w-full aspect-square object-cover border border-rl dark:border-rdl"></button>';
    }).join('');
    var credit = (ig && HANDLE.test(ig))
      ? 'Photographs by the steward · @' + esc(ig)
      : 'Photographs by the steward';
    var box = document.createElement('div');
    box.id = 'gardenPhotos';
    box.className = 'mt-6 pt-6 border-t border-rl dark:border-rdl';
    box.innerHTML = '<div class="grid grid-cols-2 md:grid-cols-' + photos.length + ' gap-2">' + cells + '</div>' +
      '<div class="text-xs opacity-60 mt-2">' + credit + '</div>';
    grid.parentNode.insertBefore(box, grid.nextSibling);

    // In-page viewer: click a tile to see it large; click or Esc to close.
    var view = null;
    function close() { if (view && view.parentNode) view.parentNode.removeChild(view); view = null; }
    function open(i) {
      close();
      var p = photos[i], src = p.src.charAt(0) === '/' ? p.src : '/' + p.src;
      view = document.createElement('div');
      view.setAttribute('role', 'dialog');
      view.setAttribute('aria-label', p.alt || 'Garden photograph');
      view.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.85);display:flex;' +
        'align-items:center;justify-content:center;padding:4vmin;cursor:zoom-out';
      view.innerHTML = '<figure style="margin:0;max-width:100%;max-height:100%;text-align:center">' +
        '<img src="' + esc(src) + '" alt="' + esc(p.alt || '') + '" style="max-width:100%;max-height:86vh;object-fit:contain">' +
        (p.alt ? '<figcaption style="color:#f3ecdf;font-size:13px;margin-top:10px;opacity:.85">' + esc(p.alt) + '</figcaption>' : '') +
        '</figure>';
      view.addEventListener('click', close);
      document.body.appendChild(view);
    }
    if (box.querySelectorAll) Array.prototype.forEach.call(box.querySelectorAll('button[data-photo]'), function (b) {
      b.addEventListener('click', function () { open(+b.getAttribute('data-photo')); });
    });
    if (document.addEventListener) document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  /* ---- 6. Designer-attested credential ----------------------------
   * A practice confirmed what it designed, planted or built, and the owner
   * agreed to publication. Shown beside the verification label, never in
   * place of it: provenance, not ecological verification. No score effect. */
  function renderAttestation(R) {
    var d = R.designer_attestation;
    var tags = el('heroTags');
    if (!d || !d.practice || !tags || el('designerAttested')) return;
    var words = { design: 'designed', planting: 'planted', construction: 'built' };
    var did = (d.attested || []).map(function (a) { return words[a] || a; });
    var what = did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did[did.length - 1] : (did[0] || 'made');
    var span = document.createElement('span');
    span.id = 'designerAttested';
    span.className = 'text-xs border border-rl dark:border-rdl px-3 py-1.5';
    span.textContent = 'Designer-attested · ' + d.practice;
    span.title = d.practice + ' confirms it ' + what + ' this garden' +
      (d.works_completed ? ' (completed ' + d.works_completed + ')' : '') +
      '. This records who made the garden; verification of what grows and lives here is separate.';
    tags.appendChild(document.createTextNode(' '));
    tags.appendChild(span);
  }

  function renderEstablishment(R) {
    renderNewlyPlanted(R);
    renderWildlife(R);
    renderLinks(R);
    renderGardenPhotos(R);
    renderAttestation(R);
    var E = R.establishment;
    if (!E || el('establishment')) return;
    var species = el('species');
    if (!species || !species.parentNode) return;

    var obs = (E.observations || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var last = obs.length ? obs[obs.length - 1] : null;
    var planted = E.plants_planted;
    var alive = last && last.plants_alive != null ? last.plants_alive : null;
    var survival = (alive != null && planted) ? Math.round(100 * alive / planted) + '%' : '—';
    var recruits = last && last.self_sown ? last.self_sown.length : 0;
    var soil = last && checksDone(last.soil_checks);
    var water = last && checksDone(last.water_checks);
    var cover = (last && last.cover_pct) || {};

    var rows = obs.map(function (o) {
      var s = checksDone(o.soil_checks), w = checksDone(o.water_checks);
      return '<tr class="border-t border-rl dark:border-rdl">' +
        '<td class="py-2 pr-4 font-mono text-xs">' + esc(o.date) + '</td>' +
        '<td class="py-2 pr-4 text-xs">' + esc(o.label || o.type || '') + '</td>' +
        '<td class="py-2 pr-4 text-xs">' + (o.plants_alive != null && planted ? o.plants_alive + ' of ' + planted : '—') + '</td>' +
        '<td class="py-2 pr-4 text-xs">' + (s ? s.yes + ' of ' + s.total : '—') + '</td>' +
        '<td class="py-2 pr-4 text-xs">' + (w ? w.yes + ' of ' + w.total : '—') + '</td>' +
        '<td class="py-2 text-xs">' + ((o.self_sown || []).length || '—') + '</td></tr>';
    }).join('');

    var html =
      '<section id="establishment" class="stagger">' +
        '<div class="section-label mb-1">Measured over time · not part of the score yet</div>' +
        '<h2 class="font-serif text-4xl mb-3">Establishment</h2>' +
        (isNewlyPlanted(R) ? '<p class="text-sm mb-3 max-w-2xl" style="color:#7a9e5f">Newly planted. The score is a planting-day baseline, measured again at 3, 6 and 12 months as the garden grows in.</p>' : '') +
        '<p class="text-sm opacity-70 mb-6 max-w-2xl">A garden’s score on planting day describes what was put in. ' +
        'This record follows what happens next: how many plants survive, how the layers fill in, whether the soil ' +
        'comes alive and whether indigenous plants start seeding themselves. ' +
        '<a href="/how-it-works.html#establishment" class="underline">How we measure it</a></p>' +
        '<div class="grid md:grid-cols-4 gap-4 mb-6">' +
          cell('Planted', E.planted_date || '—') +
          cell('Plants planted', planted != null ? planted + (E.density_per_sqm ? ' · ' + E.density_per_sqm + ' per m²' : '') : '—') +
          cell('Survival', survival + (last ? ' · ' + last.date : '')) +
          cell('Self-sown indigenous', recruits ? String(recruits) : 'None yet') +
        '</div>' +
        '<div class="grid lg:grid-cols-12 gap-6 mb-6">' +
          '<div class="lg:col-span-6 border border-rl dark:border-rdl bg-white dark:bg-rdp p-6">' +
            '<div class="section-label mb-3">Layer cover · ' + esc(last ? last.date : 'not measured') + '</div>' +
            LAYERS.map(function (l) { return bar(l[1], cover[l[0]]); }).join('') +
          '</div>' +
          '<div class="lg:col-span-6 border border-rl dark:border-rdl bg-white dark:bg-rdp p-6">' +
            '<div class="section-label mb-3">Field checks · latest</div>' +
            '<div class="text-sm mb-2">Soil: ' + (soil ? soil.yes + ' of ' + soil.total + ' checks' + (soil.known < soil.total ? ' (' + (soil.total - soil.known) + ' not yet checked)' : '') : '—') + '</div>' +
            '<div class="text-sm mb-4">Water: ' + (water ? water.yes + ' of ' + water.total + ' checks' + (water.known < water.total ? ' (' + (water.total - water.known) + ' not yet checked)' : '') : '—') + '</div>' +
            '<div class="text-xs opacity-60 leading-relaxed">Each check is a simple observation anyone can repeat: drainage, soil crumb, earthworms, mulch breaking down, roots, runoff, standing water, bare soil.</div>' +
          '</div>' +
        '</div>' +
        (rows ? '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-6 overflow-x-auto">' +
          '<div class="section-label mb-3">Measurements</div>' +
          '<table class="w-full text-left"><thead><tr class="section-label">' +
          '<th class="pb-2 pr-4 font-normal">Date</th><th class="pb-2 pr-4 font-normal">Visit</th><th class="pb-2 pr-4 font-normal">Alive</th>' +
          '<th class="pb-2 pr-4 font-normal">Soil</th><th class="pb-2 pr-4 font-normal">Water</th><th class="pb-2 font-normal">Self-sown</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table></div>' : '') +
      '</section>';

    function cell(label, value) {
      return '<div class="border border-rl dark:border-rdl bg-white dark:bg-rdp p-4"><div class="section-label mb-1">' +
        esc(label) + '</div><div class="text-sm">' + esc(value) + '</div></div>';
    }

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) species.parentNode.insertBefore(wrap.firstChild, species);
  }

  root.renderEstablishment = renderEstablishment;
  root.erRenderWildlife = renderWildlife;
  root.erIsNewlyPlanted = isNewlyPlanted;
  root.erParseMonth = parseMonth;
})(typeof window !== 'undefined' ? window : this);
