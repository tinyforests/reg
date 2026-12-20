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

function selfTest() {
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
    for (const finding of findings(contents)) {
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
