/* Run the unmodified inbox client against a small DOM and controllable network.
 * This checks asynchronous behaviour, not browser layout or image decoding.
 * No browser, dependencies, live requests or real admin credentials are used.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const client = fs.readFileSync(path.join(__dirname, '../js/steward-admin.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../admin/index.html'), 'utf8');

class Element {
  constructor(tag, document) {
    this.tagName = tag.toLowerCase(); this.ownerDocument = document;
    this.nodeType = tag === '#text' ? 3 : 1; this.childNodes = []; this.parentNode = null;
    this.dataset = {}; this.attributes = {}; this.listeners = {};
    this.id = ''; this.name = ''; this.className = ''; this.value = ''; this._text = '';
    this.hidden = false; this.disabled = false; this.open = false; this.files = [];
    this.classList = {
      contains: value => this.className.split(/\s+/).includes(value),
      toggle: (value, force) => {
        const values = new Set(this.className.split(/\s+/).filter(Boolean));
        const enabled = force === undefined ? !values.has(value) : force;
        if (enabled) values.add(value); else values.delete(value);
        this.className = [...values].join(' '); return enabled;
      }
    };
  }
  get textContent() { return this._text + this.childNodes.map(child => child.textContent).join(''); }
  set textContent(value) { this.replaceChildren(); this._text = String(value); }
  append(...children) {
    for (let child of children) {
      if (typeof child === 'string') child = this.ownerDocument.createTextNode(child);
      child.parentNode = this; this.childNodes.push(child);
    }
  }
  replaceChildren(...children) {
    this.childNodes.forEach(child => { child.parentNode = null; });
    this.childNodes = []; this._text = ''; this.append(...children);
  }
  replaceWith(element) {
    const parent = this.parentNode; assert(parent, 'Cannot replace a detached node');
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1, element);
    element.parentNode = parent; this.parentNode = null;
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
    else if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(value);
    else if (name === 'hidden' || name === 'disabled') this[name] = true;
    else this[name] = String(value);
  }
  removeAttribute(name) { delete this.attributes[name]; if (name === 'src') delete this.src; }
  addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); }
  emit(type) {
    const event = {type, target:this, preventDefault() { this.defaultPrevented = true; }};
    for (const listener of this.listeners[type] || []) listener(event);
  }
  click() { if (!this.disabled) this.emit('click'); }
  focus() { this.ownerDocument.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; this.emit('close'); }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map(value => value.trim());
    const matches = element => selectors.some(value => {
      if (value.startsWith('.')) return element.classList.contains(value.slice(1));
      const attribute = /^\[data-([a-z-]+)(?:="([^"]*)")?\]$/.exec(value);
      if (attribute) {
        const key = attribute[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        return key in element.dataset && (attribute[2] === undefined || element.dataset[key] === attribute[2]);
      }
      return element.tagName === value;
    });
    const out = [];
    const visit = element => { for (const child of element.childNodes) { if (matches(child)) out.push(child); visit(child); } };
    visit(this); return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  get elements() { return Object.fromEntries(this.querySelectorAll('input,textarea,select,button').filter(element => element.name).map(element => [element.name, element])); }
}

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, String(value)), removeItem:key => values.delete(key), values};
}
function createDocument() {
  const document = {createElement:tag => new Element(tag, document), createTextNode:text => { const node = new Element('#text', document); node.textContent = text; return node; }};
  document.documentElement = document.createElement('html');
  document.querySelectorAll = selector => document.documentElement.querySelectorAll(selector);
  document.getElementById = id => {
    const visit = element => element.id === id ? element : element.childNodes.map(visit).find(Boolean);
    return visit(document.documentElement) || null;
  };
  // Read actual control IDs and initial attributes from the page. Only static
  // ancestors are flattened; the client builds the complete dynamic subtree.
  for (const match of html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)) {
    if (!/\bid="|\bdata-summary="/.test(match[2])) continue;
    const element = document.createElement(match[1]);
    for (const attr of match[2].matchAll(/([a-z][a-z0-9-]*)(?:="([^"]*)")?/gi)) element.setAttribute(attr[1], attr[2] ?? '');
    document.documentElement.append(element);
  }
  document.getElementById('queueFilter').value = 'all';
  return document;
}

const fixtures = ['A', 'B'].map(letter => ({garden_id:'fixture-' + letter, garden_name:'Garden ' + letter, stage:'published', counts:{items:1, unseen:1, needs_review:1, photos:0}, workflow:{revision:0, seasonal_preference:'unknown'}, claim:{status:'unknown'}}));
function detail(letter, photos = []) {
  return {ok:true, garden:structuredClone(fixtures.find(garden => garden.garden_id === 'fixture-' + letter)), photos,
    items:[{item_id:'note-' + letter, type:'note', title:'Private observation ' + letter, body:'Evidence for ' + letter, review:{revision:0}, needs_review:true}], contacts:[], warnings:[]};
}
const photograph = index => ({photo_id:'photo-' + index, name:'private-' + index + '.jpg', available:true, source:'Steward email'});
const photoResponse = {ok:true, data_url:'data:image/jpeg;base64,/9j/4A==', mime_type:'image/jpeg'};
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness({local = storage(), session = storage(), honourAbort = false} = {}) {
  const document = createDocument(), requests = [], timers = new Map(), created = [], revoked = [];
  let nextTimer = 0, nextBlob = 0;
  const location = {origin:'https://ecologicalregistry.org', pathname:'/admin/', search:''};
  class TestURL extends URL {}
  TestURL.createObjectURL = blob => { assert(blob instanceof Blob); const url = 'blob:fixture-' + ++nextBlob; created.push(url); return url; };
  TestURL.revokeObjectURL = url => revoked.push(url);
  const window = {document, location, confirm:() => true, addEventListener() {}};
  const context = {
    window, document, location, history:{replaceState(_state, _title, url) { location.search = new URL(url, location.origin).search; }},
    sessionStorage:session, localStorage:local, URL:TestURL, URLSearchParams, Blob, AbortController,
    atob:value => Buffer.from(value, 'base64').toString('binary'),
    setTimeout:(fn, delay) => { const id = ++nextTimer; timers.set(id, {fn, delay}); return id; },
    clearTimeout:id => timers.delete(id),
    fetch:(url, options) => new Promise((resolve, reject) => {
      const request = {url, options, body:JSON.parse(options.body), timer:nextTimer,
        respond:data => resolve({ok:true, json:() => Promise.resolve(data)})};
      if (honourAbort) options.signal.addEventListener('abort', () => { const error = new Error('Aborted'); error.name = 'AbortError'; reject(error); });
      requests.push(request);
    })
  };
  vm.runInNewContext(client, context, {filename:'steward-admin.js'});
  const byId = id => { const element = document.getElementById(id); assert(element, 'Missing control: ' + id); return element; };
  const latest = action => { const request = requests.findLast(value => value.body.action === action); assert(request, 'No request: ' + action); return request; };
  const button = (text, container = document.documentElement) => { const match = container.querySelectorAll('button').find(element => element.textContent === text); assert(match, 'Missing button: ' + text); return match; };
  return {document, requests, timers, created, revoked, local, session, location, byId, latest, button,
    expire(request) { const timer = timers.get(request.timer); assert(timer); assert.equal(timer.delay, 65000); timers.delete(request.timer); timer.fn(); },
    async unlock() {
      byId('adminKey').value = 'fixture-admin-key'; byId('accessForm').emit('submit');
      latest('overview').respond({ok:true, gardens:structuredClone(fixtures), warnings:[]}); await flush();
      assert.equal(byId('inboxApp').hidden, false); assert.equal(byId('accessPanel').hidden, true);
    },
    choose(letter) {
      const choice = byId('gardenList').querySelectorAll('button').find(element => element.querySelector('strong')?.textContent === 'Garden ' + letter);
      assert(choice); choice.click(); return latest('garden');
    }
  };
}

async function delayedGardenSwitch() {
  const h = harness(); await h.unlock();
  const older = h.choose('A'), newer = h.choose('B');
  newer.respond(detail('B')); await flush();
  assert.match(h.byId('detailContent').textContent, /Private observation B/);
  older.respond(detail('A')); await flush();
  assert.match(h.byId('detailContent').textContent, /Private observation B/);
  assert.doesNotMatch(h.byId('detailContent').textContent, /Private observation A/);
  assert.equal(h.location.search, '?garden=fixture-B');
  assert.equal(h.byId('detailLoading').hidden, true);
}

async function delayedPhotoAfterLock() {
  const h = harness(); await h.unlock();
  h.choose('A').respond(detail('A', [photograph(1), photograph(2)])); await flush();
  h.button('View photograph').click(); h.latest('photo').respond(photoResponse); await flush();
  assert.equal(h.created.length, 1);
  const image = h.byId('detailContent').querySelector('img'); assert(image); image.click();
  assert.equal(h.byId('photoDialog').open, true);
  h.button('View photograph').click(); const delayed = h.latest('photo');
  h.byId('signOut').click();
  assert.equal(delayed.options.signal.aborted, true);
  assert.deepEqual(h.revoked, h.created);
  assert.equal(h.byId('photoDialog').open, false); assert(!h.byId('fullPhoto').src);
  assert.equal(h.byId('detailContent').textContent, '');
  // Deliberately deliver despite AbortSignal, exercising the session guard too.
  delayed.respond(photoResponse); await flush();
  assert.equal(h.created.length, 1, 'A late image must not create another blob');
  assert.equal(h.byId('detailContent').textContent, '');
  assert.equal(h.byId('gardenList').textContent, '');
  assert.equal(h.byId('inboxApp').hidden, true); assert.equal(h.byId('accessPanel').hidden, false);
  assert.equal(h.session.getItem('er_steward_admin_session'), null);
  assert(![...h.session.values.values(), ...h.local.values.values()].some(value => value.includes('data:image') || value.includes('blob:')));
}

async function timeoutThenRetry() {
  const h = harness({honourAbort:true}); await h.unlock();
  const stalled = h.choose('A'); h.expire(stalled); await flush();
  assert.equal(stalled.options.signal.aborted, true);
  assert.equal(h.byId('detailLoading').hidden, true);
  assert.match(h.byId('detailContent').textContent, /taking too long to respond/);
  h.button('Try again').click();
  assert.notEqual(h.latest('garden'), stalled); h.latest('garden').respond(detail('A')); await flush();
  assert.match(h.byId('detailContent').textContent, /Private observation A/);
  assert.doesNotMatch(h.byId('detailContent').textContent, /taking too long to respond/);
  assert.equal(h.timers.size, 0, 'Settled requests clear their timeout callbacks');
}

async function legacyKeyLockReload() {
  for (const key of ['er_admin_token', 'er-admin-token']) {
    const local = storage({[key]:'fixture-legacy-key'}), session = storage();
    const first = harness({local, session});
    assert.equal(first.requests.length, 1); assert.equal(first.latest('overview').body.admin_token, 'fixture-legacy-key');
    first.latest('overview').respond({ok:true, gardens:structuredClone(fixtures), warnings:[]}); await flush();
    first.byId('signOut').click(); assert.equal(session.getItem('er_steward_admin_locked'), '1');
    const reloaded = harness({local, session}); await flush();
    assert.equal(reloaded.requests.length, 0, 'Explicit lock must survive reload with a legacy key present');
    assert.equal(reloaded.byId('inboxApp').hidden, true);
    await reloaded.unlock();
    assert.equal(session.getItem('er_steward_admin_locked'), null);
    assert.equal(session.getItem('er_steward_admin_session'), 'fixture-admin-key');
    assert.equal(local.getItem(key), 'fixture-legacy-key', 'Other admin surfaces retain their existing storage');
  }
}

(async () => {
  await delayedGardenSwitch();
  await delayedPhotoAfterLock();
  await timeoutThenRetry();
  await legacyKeyLockReload();
  console.log('Steward admin lifecycle: delayed garden/photo responses, lock cleanup, timeout retry and legacy-key reload passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
