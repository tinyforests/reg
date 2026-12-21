#!/usr/bin/env node
'use strict';

// Scan working-tree contents of tracked files. Diagnostics never print matches.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const digest = text => crypto.createHash('sha256').update(text).digest('hex');
// Keep a fingerprint, not the complete identifier, in the public source.
const blockedIdentifiers = [{
  prefix: '1Em5FvJh', length: 44,
  sha256: '84fff2d5e80e4ac244032fe996c1002e499367f5e1fa37d879630b66d1b3fcee'
}];

function findings(text, identifiers = blockedIdentifiers) {
  const found = [];
  const add = (index, kind) => found.push({
    line: text.slice(0, index).split('\n').length, kind
  });
  for (const match of text.matchAll(/docs\.google\.com\/spreadsheets\/d\/e\//gi)) {
    add(match.index, 'published spreadsheet URL');
  }
  for (const match of text.matchAll(/AIza[0-9A-Za-z_-]{35}/g)) {
    add(match.index, 'browser API key');
  }
  for (const item of identifiers) {
    let index = text.indexOf(item.prefix);
    while (index !== -1) {
      if (digest(text.slice(index, index + item.length)) === item.sha256) {
        add(index, 'private sheet identifier');
      }
      index = text.indexOf(item.prefix, index + 1);
    }
  }
  for (const match of text.matchAll(/(?<![\w])04\d{2}[ \t-]?\d{3}[ \t-]?\d{3}(?![\w])/g)) {
    if (match[0].replace(/\D/g, '') !== '0400000000') {
      add(match.index, 'Australian mobile number');
    }
  }
  return found;
}

// Check the full web file, including inline scripts, templates and visible copy.
// Only existing contact mailboxes get an exception outside example fields.
function emailFindings(text, file = "") {
  const found = [];
  const contacts = new Set(['hello@ecologicalregistry.org', 'hello@gardenerandson.com.au']);
  const examples = new Set(['example.com', 'example.org', 'example.net', 'gardenerandson.com']);
  const normal = text
    .replace(/&(?:commat|#0*64|#x0*40);|%40|\\(?:x40|u0040)/gi, '@')
    .replace(/&(?:period|#0*46|#x0*2e);|%2e|\\(?:x2e|u002e)/gi, '.')
    .replace(/["'\x60][ \t]*\+[ \t]*["'\x60]/g, '');
  const emails = /[a-z0-9._%+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;
  for (const m of normal.matchAll(emails)) {
    const domain = m[1].toLowerCase();
    if (examples.has(domain) || /\.(?:invalid|test)$/.test(domain)) continue;
    if (/^\d+(?:\.\d+)+$/.test(domain) && normal.slice(0, m.index).endsWith('https://unpkg.com/')) continue;
    // One historic notification recipient is documented in the operator notes.
    const documented = file === 'docs/pending-work.md' && digest(m[0]) === 'd2f3855cbc544b2415f84b737bd1b10ee8d28431499a255166c86f0428a32bd7';
    if (documented || contacts.has(m[0].toLowerCase())) {
      const before = normal.slice(Math.max(0, m.index - 250), m.index);
      if (!/\b(?:placeholder|example|sample|e\.g\.)["']?\s*(?::|=|,)?\s*["'\x60]?[^"'\x60<>\n]*$/i.test(before)) continue;
    }
    found.push({line:normal.slice(0, m.index).split('\n').length, kind:'unapproved email example or contact'});
  }
  return found;
}

function selfTest() {
  assert.equal(emailFindings('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js').length, 0);
  for (const domain of ['example.com', 'EXAMPLE.ORG', 'example.net', 'mail.invalid', 'x.test', 'gardenerandson.com']) {
    assert.equal(emailFindings('<input placeholder="user@' + domain + '">').length, 0);
  }
  for (const sample of [
    '<input placeholder=person@outside.org>', 'placeholder: "person@outside.org"',
    'field.placeholder = ' + "'person@outside.org'", 'Example: person@outside.org',
    'const hint = "person" + "@" + "outside.org"', 'person&#64;outside.org',
    'user@example.com.other', 'user@notexample.org', 'user@gardenerandson.com.other',
    '<input placeholder="hello@ecologicalregistry.org">'
  ]) assert.equal(emailFindings(sample).length, 1);
  assert.equal(emailFindings('<a href="mailto:hello@ecologicalregistry.org">Contact</a>').length, 0);
  assert.equal(findings('https://docs.google.com/' + 'spreadsheets/d/e/fixture/pub').length, 1);
  const key = 'AIza' + 'x'.repeat(35);
  const mobile = ['0412', '345', '678'];
  const identifier = 'fixture-' + 'q'.repeat(36);
  const fingerprint = [{ prefix: 'fixture-', length: 44, sha256: digest(identifier) }];
  assert.deepEqual(findings('\n' + key), [{ line: 2, kind: 'browser API key' }]);
  assert.equal(findings(key.slice(0, -1)).length, 0);
  for (const separator of [' ', '', '-']) {
    assert.equal(findings(mobile.join(separator)).length, 1);
  }
  assert.equal(findings('0400 000 000').length, 0);
  assert.equal(findings('0400000000').length, 0);
  assert.equal(findings('a' + mobile.join('') + 'b').length, 0);
  assert.equal(findings('prefix' + identifier + 'suffix', fingerprint).length, 1);
  assert.equal(findings(identifier.replace(/q$/, 'z'), fingerprint).length, 0);
}

function main() {
  selfTest();
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: path.resolve(__dirname, '..'), encoding: 'utf8'
  }).trim();
  const files = execFileSync('git', ['ls-files', '-z'], {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
  }).split('\0').filter(Boolean);
  let failures = 0;
  for (const file of files) {

    let contents;
    try {
      const absolute = path.join(root, file);
      contents = fs.lstatSync(absolute).isSymbolicLink()
        ? fs.readlinkSync(absolute)
        : fs.readFileSync(absolute).toString('latin1');
    } catch (error) {
      if (error.code === 'ENOENT') continue; // A tracked deletion.
      console.error(file + ': unable to scan');
      failures++;
      continue;
    }
    const issues = findings(contents);
    if (/\.(?:html?|[cm]?jsx?|tsx?|css|svg|geojson|json|xml|txt|md)$/i.test(file) && !file.startsWith('scripts/')) {
      issues.push(...emailFindings(contents, file));
    }
    for (const finding of issues) {
      if (file.startsWith('scripts/appsscript/') && finding.kind !== 'published spreadsheet URL') continue;
      console.error(file + ':' + finding.line + ': ' + finding.kind);
      failures++;
    }
  }
  if (failures) {
    console.error('Public-file scan failed: ' + failures + ' finding(s).');
    process.exitCode = 1;
  } else {
    console.log('Public-file scan passed (including detector regression checks).');
  }
}

if (require.main === module) main();
module.exports = { findings };
