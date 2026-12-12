// Checks the ?src= campaign tag is stored (column AP), eligible campaigns get
// Find My EVC plant-offer emails (including legacy tags), and other signups receive no offer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('scripts/appsscript/Code.gs', 'utf8');

function run(src, photos) {
  const rows = [], mails = [], header = {}, cells = {}, files = [], folders = [];
  let shared = 0;
  const sheet = {
    getMaxColumns: () => 46, insertColumnsAfter() {},
    getRange: (r, c) => ({
      getValue: () => header[c] || '', setValue: v => { header[c] = v; },
      setValues: vals => vals[0].forEach((v, i) => { cells[c + i] = v; })
    }),
    appendRow: r => rows.push(r), getLastRow: () => 2
  };
  const ss = { getSheetByName: () => sheet, getActiveSheet: () => sheet, getUrl: () => 'sheet-url', insertSheet: () => sheet };
  const folder = name => ({
    name, getUrl: () => 'drive://' + name,
    createFolder: n => { const f = folder(n); folders.push(f); return f; },
    createFile: b => { files.push(b); return { setSharing() { shared++; } }; },
    setSharing() { shared++; }
  });
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    GmailApp: { getAliases: () => ['hello@ecologicalregistry.org'], sendEmail: (to, subject, body) => mails.push({ to, subject, body }) },
    MailApp: { sendEmail: m => mails.push(m) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    ContentService: { createTextOutput: t => ({ setMimeType: () => t }), MimeType: { JSON: 'json' } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    Utilities: {
      base64Decode: b => [...Buffer.from(b, 'base64')],
      newBlob: (bytes, type, name) => ({ bytes, type, name })
    },
    DriveApp: { getFoldersByName: () => ({ hasNext: () => false }), createFolder: n => { const f = folder(n); folders.push(f); return f; } },
    UrlFetchApp: {}, Session: {}, console
  });
  vm.runInContext(code, ctx);
  const out = vm.runInContext('handleEnrolment', ctx)({
    steward_name: 'Test Reader', steward_email: 'reader@example.com', garden_address: '1 Test St, Hawthorn',
    provisional_score_total: 65, provisional_tier: 'Rich Habitat Garden', enrol_src: src, photos
  }, { get: () => null, put() {} });
  return { out, rows, mails, header, cells, files, folders, shared };
}

const a = run('ThreeNeatThings');
assert.equal(a.header[42], 'enrol_src');
assert.equal(a.rows[0].length, 42);
assert.equal(a.rows[0][41], 'threeneatthings');
const notify = a.mails.find(m => m.to !== 'reader@example.com');
const steward = a.mails.find(m => m.to === 'reader@example.com');
assert.match(notify.subject, /^6 FREE PLANTS \(Find My EVC\)/);
assert.match(notify.body, /^FIND MY EVC OFFER/);
assert.match(notify.body, /Source:\s+threeneatthings/);
assert.match(steward.body, /six free indigenous plants are set aside for you/);
assert.match(steward.body, /Warmly,/);
assert.match(steward.body, /With the Find My EVC offer,/);
assert.doesNotMatch(notify.subject + notify.body + steward.body, /Three Neat Things/i);

const evc = run('FindMyEVC');
assert.equal(evc.out, '{"ok":true}');
assert.equal(evc.rows[0][41], 'findmyevc');
const evcNotify = evc.mails.find(m => m.to !== 'reader@example.com');
const evcSteward = evc.mails.find(m => m.to === 'reader@example.com');
assert.match(evcNotify.subject, /^6 FREE PLANTS \(Find My EVC\)/);
assert.match(evcNotify.body, /^FIND MY EVC OFFER: six free indigenous plants promised\./);
assert.match(evcNotify.body, /Source:\s+findmyevc/);
assert.match(evcNotify.body, /Email them to arrange collection from Auburn Road\./);
assert.match(evcSteward.body, /With the Find My EVC offer, six free indigenous plants are set aside for you\./);
assert.match(evcSteward.body, /email you in the next few days with the six we have chosen for your garden/);
assert.match(evcSteward.body, /140 Auburn Road, Hawthorn/);
assert.doesNotMatch(evcNotify.subject + evcNotify.body + evcSteward.body, /Three Neat Things|THREE NEAT THINGS/);

const b = run('');
assert.equal(b.rows[0][41], '');
const n2 = b.mails.find(m => m.to !== 'reader@example.com');
assert.match(n2.subject, /^New self-enrolment:/);
assert.match(n2.body, /Source:\s+\(direct\)/);
assert.doesNotMatch(b.mails.find(m => m.to === 'reader@example.com').body, /free indigenous plants/);

for (const src of ['newsletter', 'findmyevc-other', '__proto__', 'constructor']) {
  const other = run(src);
  assert.equal(other.rows[0][41], src);
  assert.match(other.mails.find(m => m.to !== 'reader@example.com').subject, /^New self-enrolment:/);
  for (const mail of other.mails) assert.doesNotMatch(mail.body, /free indigenous plants/);
}

assert.equal(run('=HYPERLINK("x")').rows[0][41], 'hyperlinkx');
// Photos: valid JPEGs saved privately in a per-submission folder, counted in AS/AT.
const jpg = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes').toString('base64');
const p = run('', [{ name: 'a.jpg', data: jpg }, { name: 'b.jpg', data: jpg }, { name: 'bad', data: 'data:text/html;base64,PGI+' }]);
assert.equal(p.header[45], 'photo_count');
assert.equal(p.header[46], 'photo_folder');
assert.equal(p.cells[45], 2);
assert.match(String(p.cells[46]), /^drive:\/\/SUB-/);
assert.equal(p.files.length, 2);
assert.equal(p.shared, 0, 'enrolment photos must never be link-shared');
assert.match(p.files[0].name, /^SUB-.*_01\.jpg$/);
const pn = p.mails.find(m => m.to !== 'reader@example.com');
assert.match(pn.body, /Photos:\s+2 \(private\).*1 rejected/);
assert.match(p.mails.find(m => m.to === 'reader@example.com').body, /Thank you for the 2 photographs/);
assert.match(a.mails.find(m => m.to === 'reader@example.com').body, /reply to this email with a few photographs/);
assert.doesNotMatch(a.mails.find(m => m.to === 'reader@example.com').body, /verification visit/);
// More than six: only six saved.
const many = run('', Array.from({ length: 8 }, () => ({ data: jpg })));
assert.equal(many.files.length, 6);
// No photos: row still written, AS/AT zero/blank, Rich Habitat tier kept.
assert.equal(b.cells[45], 0);
assert.equal(b.rows[0][18], 'Rich Habitat Garden');

console.log('PASS enrol source stored in AP, current and legacy eligible tags use Find My EVC offer copy, direct and unknown sources excluded, photos saved privately (max six), tiers kept');
