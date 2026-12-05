// Steward endpoints must refuse callers without a valid session for that garden.
// Runs the real Code.gs against an in-memory spreadsheet.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function makeSheet(name) {
  const rows = [];
  return {
    name, rows,
    appendRow(r) { rows.push(r.slice()); },
    getLastRow() { return rows.length; },
    getRange(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      return {
        getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[r - 1 + i] || [])[c - 1 + j]) ?? '')); },
        setValues(v) { v.forEach((row, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; row.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; }); }); },
        setValue(x) { rows[r - 1] = rows[r - 1] || []; rows[r - 1][c - 1] = x; },
      };
    },
    setFrozenRows() {},
  };
}
const sheets = {};
const ss = {
  getSheetByName: n => sheets[n] || null,
  insertSheet: n => (sheets[n] = makeSheet(n)),
};
const mail = [];
const props = { ADMIN_TOKEN: 'admin-secret' };
let tok = 0;
const ctx = vm.createContext({
  console, Date, Math, JSON, String, Number, parseInt, parseFloat, isNaN, Object, Array,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => { const m = {}; return { get: k => m[k] || null, put: (k, v) => { m[k] = v; } }; } },
  MailApp: { sendEmail: (...a) => mail.push(a) },
  GmailApp: { sendEmail: (...a) => mail.push(a) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => 'u' + (++tok) + '-0000', computeDigest: () => [], DigestAlgorithm: {}, base64EncodeWebSafe: s => String(s) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return { body: t }; } }) },
});
for (const f of ['Code.gs', 'FieldRecords.gs', 'Plants.gs']) vm.runInContext(fs.readFileSync('scripts/appsscript/' + f, 'utf8'), ctx);

const GID = 'g-test';
const session = vm.runInContext(`_issueStewardSession('${GID}', 'Steward@Example.com', SpreadsheetApp.getActiveSpreadsheet())`, ctx);
const other = vm.runInContext(`_issueStewardSession('g-other', 'other@example.com', SpreadsheetApp.getActiveSpreadsheet())`, ctx);
const get = q => JSON.parse(ctx.doGet({ parameter: q }).body);
const base = { garden_id: GID };

// No session, wrong-garden session, forged email: all refused, nothing written.
for (const extra of [{}, { session_token: other }, { session_token: 'nope', email: 'steward@example.com' }]) {
  assert.equal(get({ ...base, ...extra, action: 'add_field_note', title: 't', notes: 'n' }).ok, false);
  assert.equal(get({ ...base, ...extra, action: 'add_species', species: 'Themeda triandra' }).ok, false);
  assert.equal(get({ ...base, ...extra, action: 'set_log_visibility', entry_index: '0', public: 'true' }).ok, false);
  const sd = get({ ...base, ...extra, action: 'get_steward_data' });
  assert.deepEqual([sd.notes.length, sd.species.length], [0, 0]);
}
assert.equal(get({ action: 'save_garden_coords', garden_id: GID, lat: '-37.8', lng: '145.0' }).ok, false);
for (const n of ['Steward Notes', 'Steward Species', 'Log Visibility', 'Garden Coords'])
  assert.ok(!sheets[n] || sheets[n].getLastRow() <= 1, n + ' written without auth');

// Valid steward session: writes land, email comes from the session not the client.
const s = { ...base, session_token: session };
assert.equal(get({ ...s, action: 'add_field_note', title: 'Frogs', notes: 'Heard', email: 'forged@x.com' }).ok, true);
assert.equal(sheets['Steward Notes'].rows.at(-1)[5], 'steward@example.com');
assert.equal(get({ ...s, action: 'add_species', species: 'Themeda triandra' }).ok, true);
assert.equal(get({ ...s, action: 'set_log_visibility', entry_index: '0', public: 'true' }).ok, true);
const sd = get({ ...s, action: 'get_steward_data' });
assert.deepEqual([sd.notes.length, sd.species.length], [1, 1]);
// Notes and species still invisible to the public.
const pub = get({ ...base, action: 'get_steward_data' });
assert.deepEqual([pub.notes.length, pub.species.length], [0, 0]);

// Admin token works for both.
assert.equal(get({ ...base, admin_token: 'admin-secret', action: 'add_species', species: 'Poa labillardierei' }).ok, true);
assert.equal(get({ action: 'save_garden_coords', garden_id: GID, lat: '-37.8', lng: '145.0', admin_token: 'admin-secret' }).ok, true);

// No steward upload may be shared by link.
for (const f of ['Code.gs','FieldRecords.gs','Plants.gs']) assert.ok(!/ANYONE_WITH_LINK|Access\.ANYONE\b/.test(fs.readFileSync('scripts/appsscript/'+f,'utf8')), f+' shares files publicly');

console.log('PASS steward endpoints refuse missing, wrong-garden and forged sessions; accept steward and admin; no public photo links');
