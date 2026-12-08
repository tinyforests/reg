const assert = require('node:assert/strict');
const ui = require('../js/steward-admin.js');

// Calendar-only dates remain the named Melbourne day. UTC events use Melbourne time.
assert.equal(ui.dateLabel('2026-12-08'), '8 Dec 2026');
assert.equal(ui.dateLabel('2026-12-07T21:17:36Z'), '8 Dec 2026');
assert.equal(ui.dateLabel('2026-11'), '2026-11');
assert.equal(ui.dateLabel('Nov 2026'), 'Nov 2026');
assert.equal(ui.dateLabel('Spring 2026'), 'Spring 2026');
assert.equal(ui.dateLabel(''), 'Not recorded');
assert.match(ui.today(), /^\d{4}-\d{2}-\d{2}$/);

const garden = {
  garden_id: 'fixture-garden', garden_name: 'Test planting', suburb: 'Test locality',
  steward_name: 'Test steward', stage: 'provisional', counts: { needs_review: 2, unseen: 1 },
  workflow: { follow_up_on: '2026-12-09', waiting_on: 'steward', seasonal_preference: 'paused', next_action: 'Check access' }
};
assert.equal(ui.due(garden, '2026-12-09'), true);
assert.equal(ui.due(garden, '2026-12-08'), false);
assert.equal(ui.due({ workflow: {} }, '2026-12-09'), false);
for (const filter of ['review', 'unseen', 'followup', 'awaiting', 'paused', 'provisional']) {
  assert.equal(ui.matches(garden, filter, 'TEST', '2026-12-09'), true, filter);
}
assert.equal(ui.matches(garden, 'all', 'Check access'), true);
assert.equal(ui.matches(garden, 'all', 'another garden'), false);
assert.equal(ui.matches({ counts: {}, workflow: {} }, 'review', ''), false);
// Paused relationships remain visible in the due queue; a due date does not infer contact permission.
assert.equal(ui.matches(garden, 'followup', '', '2026-12-09'), true);

for (const url of ['javascript:alert(1)', 'data:text/html,secret', 'file:///private/a.jpg', 'http://example.com', 'https://admin:secret@example.com']) {
  assert.equal(ui.safeUrl(url), '', url);
}
assert.equal(ui.safeUrl('/gardens/g-fixture/'), 'https://ecologicalregistry.org/gardens/g-fixture/');
assert.equal(ui.safeUrl('https://mail.google.com/mail/u/0/#all/example'), 'https://mail.google.com/mail/u/0/#all/example');
assert.equal(ui.publicPhotoUrl('https://ecologicalregistry.org/gardens/g-fixture/photos/a.jpg'), 'https://ecologicalregistry.org/gardens/g-fixture/photos/a.jpg');
for (const url of ['https://evil.example/images/a.jpg', 'https://ecologicalregistry.org/data/private/a.jpg', 'https://ecologicalregistry.org/images/a.svg', 'https://ecologicalregistry.org/images/a.jpg?key=secret']) assert.equal(ui.publicPhotoUrl(url), '');
assert.equal(ui.photoData('data:image/png;base64,YQ==').mime, 'image/png');
for (const value of ['data:image/svg+xml;base64,YQ==', 'https://example.com/a.png', 'data:text/html;base64,YQ==', 'data:image/png;base64,<script>']) assert.throws(() => ui.photoData(value));
assert.throws(() => ui.photoData('data:image/png;base64,' + 'Y'.repeat(6 * 1024 * 1024)));

console.log('steward admin UI: Melbourne dates, queue filters, private-image limits and URL guards passed');
