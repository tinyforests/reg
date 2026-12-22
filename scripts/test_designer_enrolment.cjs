// Designer-attested enrolment: the designer's attestation is stored, the
// steward consents start false, the owner (not the designer) gets the consent
// link, and owner_consent records yes/no once against the right token.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(__dirname + '/appsscript/Code.gs', 'utf8');

// A small grid-backed sheet: 1-based rows/columns, header in row 1.
function grid() {
  const g = [[]];
  const get = (r, c) => (g[r - 1] || [])[c - 1];
  const set = (r, c, v) => { while (g.length < r) g.push([]); g[r - 1][c - 1] = v; };
  const sheet = {
    g,
    getMaxColumns: () => 80, insertColumnsAfter() {},
    getLastRow: () => g.length, getLastColumn: () => 80,
    appendRow: row => g.push(row.slice()),
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValue: () => get(r, c) == null ? '' : get(r, c),
      setValue: v => set(r, c, v),
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = get(r + i, c + j); return v == null ? '' : v; })),
      setValues: vals => vals.forEach((row, i) => row.forEach((v, j) => set(r + i, c + j, v)))
    })
  };
  return sheet;
}

const sheet = grid();
const mails = [];
const ss = { getSheetByName: n => (n === 'Submissions' ? sheet : null), getActiveSheet: () => sheet, getUrl: () => 'sheet-url', insertSheet: () => grid() };
const ctx = vm.createContext({
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  GmailApp: { getAliases: () => ['hello@ecologicalregistry.org'], sendEmail: (to, subject, body) => mails.push({ to, subject, body }) },
  MailApp: { sendEmail: (to, subject, body) => mails.push(typeof to === 'object' ? to : { to, subject, body }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
  ContentService: { createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }), MimeType: { JSON: 'json' } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { getUuid: () => 'aaaa-bbbb-cccc-dddd', base64Decode: () => [], newBlob: () => ({}) },
  DriveApp: { getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({}) },
  UrlFetchApp: {}, Session: {}, console
});
vm.runInContext(code, ctx);
const enrol = vm.runInContext('handleEnrolment', ctx);
const consent = vm.runInContext('handleOwnerConsent', ctx);
const cache = { get: () => null, put() {} };

const base = {
  steward_name: 'Olive Owner', steward_email: 'owner@example.com', garden_address: '1 Test St, Fitzroy',
  garden_name: 'Test Garden', garden_suburb: 'Fitzroy', provisional_score_total: 48, provisional_tier: 'Ecological Garden',
  consent_record: true, consent_public_score: true, consent_contact_about_visit: true, consent_aggregate_stats: true
};
const designer = Object.assign({}, base, {
  enroller_role: 'designer', designer_practice: 'Bunya Gardens', designer_slug: 'bunya-gardens',
  designer_name: 'Tom Barry', designer_email: 'tom@example.com',
  designer_attested: ['design', 'planting', 'bogus'], works_completed: '2025-03'
});

// Validation
assert.equal(enrol(Object.assign({}, designer, { designer_practice: '' }), cache).ok, false);
assert.equal(enrol(Object.assign({}, designer, { designer_attested: [] }), cache).ok, false);
assert.equal(enrol(Object.assign({}, designer, { designer_email: 'owner@example.com' }), cache).ok, false);

// Designer submission
const out = enrol(designer, cache);
assert.equal(out.ok, true);
assert.equal(out.designer, true);
const row = sheet.g.length;
const H = sheet.g[0];
const col = name => H.indexOf(name) + 1;
assert.equal(col('enroller_role'), 47);
const v = name => sheet.g[row - 1][col(name) - 1];
assert.equal(v('enroller_role'), 'designer');
assert.equal(v('designer_practice'), 'Bunya Gardens');
assert.equal(v('designer_attested'), 'design,planting');
assert.equal(v('works_completed'), '2025-03');
assert.equal(v('owner_consent'), 'requested');
assert.equal(sheet.g[row - 1][19], false, 'T consent_record starts false for designer entries');
assert.equal(sheet.g[row - 1][20], false, 'U consent_public_score starts false');
const ownerMail = mails.find(m => m.to === 'owner@example.com');
const designerMail = mails.find(m => m.to === 'tom@example.com');
assert.ok(ownerMail, 'owner gets the consent request');
assert.match(ownerMail.subject, /Bunya Gardens would like to add your garden/);
assert.match(ownerMail.body, /designed and planted/);
assert.match(ownerMail.body, /ecologicalregistry\.org\/consent\/\?sub=SUB-[^&]+&t=aaaabbbbccccdddd/);
assert.ok(designerMail, 'designer gets a confirmation');
assert.doesNotMatch(designerMail.body, /consent\/\?sub=/, 'designer never receives the owner link');
assert.ok(!mails.some(m => /registration was received/.test(m.subject || '')), 'no steward confirmation for designer entries');

// Owner consent
const sub = sheet.g[row - 1][1];
assert.equal(consent({ sub, t: 'wrong' }).ok, false);
const peek = consent({ sub, t: 'aaaabbbbccccdddd' });
assert.equal(peek.ok, true);
assert.equal(peek.practice, 'Bunya Gardens');
assert.equal(peek.garden_name, 'Test Garden');
assert.equal(v('owner_consent'), 'requested', 'looking does not consent');
const yes = consent({ sub, t: 'aaaabbbbccccdddd', decision: 'yes' });
assert.equal(yes.status, 'given');
assert.equal(v('owner_consent'), 'given');
assert.ok(v('owner_consent_at'));
assert.equal(sheet.g[row - 1][19], true);
assert.equal(sheet.g[row - 1][20], true);
const again = consent({ sub, t: 'aaaabbbbccccdddd', decision: 'no' });
assert.equal(again.already, true);
assert.equal(v('owner_consent'), 'given', 'decision is recorded once');

// Steward submission unchanged: consents kept, role 'steward'.
const s = enrol(Object.assign({}, base, { steward_email: 'other@example.com' }), cache);
assert.equal(s.ok, true);
const r2 = sheet.g.length;
assert.equal(sheet.g[r2 - 1][19], true);
assert.equal(sheet.g[r2 - 1][46], 'steward');
assert.equal(consent({ sub: sheet.g[r2 - 1][1], t: '' }).ok, false);

console.log('PASS designer enrolment: attestation stored, consents start false, owner (not designer) gets the link, consent recorded once, steward path unchanged');

const confirmation = mails.find(m => m.to === 'other@example.com');
assert.match(confirmation.body, /48\/100/);
assert.doesNotMatch(confirmation.body, /provisional\.html|48 hours/);
ctx.GmailApp.sendEmail = () => { throw Error('mail unavailable'); };
const saved = enrol({...base, steward_email:'mail-failure@example.com'}, cache);
assert.equal(saved.ok,true);
assert.equal(saved.emailSent,false);
assert.equal(sheet.g.length,r2+1);
