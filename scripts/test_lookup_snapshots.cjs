// Privacy boundary and snapshot behaviour, using synthetic public records only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const demand = require('../js/evc-demand.js');
const fixture = () => ({generated: '2026-12-06', total: 999, lookups: [
  {date: '2026-11-30', evc_code: 55, evc_name: 'Fixture woodland', extra_private_field: 'never retained'},
  {date: '2026-12-01', evc_code: 55, evc_name: 'Fixture woodland'},
  {date: '2026-12-01', evc_code: '', evc_name: ''}
]});
const data = demand.normalise(fixture());
assert.equal(data.total, 3, 'the public records, not cached metadata, determine totals');
assert.deepEqual(Object.keys(data.lookups[0]), ['date', 'evc_code', 'evc_name']);
assert.deepEqual(data.by_month, [{month: '2026-11', count: 1}, {month: '2026-12', count: 2}]);
assert.equal(data.by_evc[0].count, 2);
assert.equal(data.by_evc.reduce((sum, row) => sum + row.count, 0), 3, 'unknown EVCs remain counted');
assert.equal(demand.normalise({lookups: []}).total, 0);
assert.equal(demand.dateLabel('2026-12-06'), '6 Dec 2026');
assert.equal(demand.dateLabel('2026-02-30'), 'Unknown date');
assert.throws(() => demand.normalise({lookups: [{date: '2026-02-30', evc_code: 55, evc_name: ''}]}));
assert.throws(() => demand.normalise({lookups: 'invalid'}));
assert.equal(demand.escapeHTML('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;');

function screenContext(file) {
  const nodes = new Map(), messages = [], intervals = [];
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {textContent: '', innerHTML: '', classList: {add() {}, remove() {}}});
    return nodes.get(id);
  };
  let source = fixture(), offline = false;
  const context = vm.createContext({
    EVCDemand: {...demand, load: async () => {
      if (offline) throw Error('offline');
      return demand.normalise(source);
    }},
    document: {getElementById: node}, location: {search: ''}, URLSearchParams,
    setInterval: (fn, ms) => {intervals.push({fn, ms});},
    fetch: async () => ({ok: true, json: async () => ({recent: []})}),
    window: {parent: {postMessage: (message, origin) => messages.push({message, origin})}}
  });
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  for (const [, script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    if (script.trim()) vm.runInContext(script, context, {filename: file});
  }
  return {context, node, messages, intervals, setSource: value => {source = value;}, setOffline: value => {offline = value;}};
}
const settle = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  const studio = screenContext('studio/lookups.html');
  await settle();
  assert.equal(studio.node('s-total').textContent, '3');
  assert.equal(studio.node('s-evc').textContent, '1');
  const stamp = studio.node('snapshot').textContent;
  assert.match(stamp, /6 Dec 2026/);
  studio.setOffline(true);
  await vm.runInContext('refresh()', studio.context);
  assert.equal(studio.node('snapshot').textContent, stamp);
  assert.equal(studio.node('s-total').textContent, '3');
  assert.match(studio.node('status').textContent, /last loaded snapshot/);
  studio.setOffline(false);
  studio.setSource({generated: '2026-12-06', lookups: []});
  await vm.runInContext('refresh()', studio.context);
  assert.equal(studio.node('s-total').textContent, '0');
  assert.match(studio.node('current').innerHTML, /No lookups/);

  const ping = screenContext('studio/ping.html');
  await settle();
  assert.equal(ping.messages.length, 0, 'the first snapshot never replays activity');
  await vm.runInContext('poll()', ping.context);
  assert.equal(ping.messages.length, 0, 'unchanged snapshots stay quiet');
  const updated = fixture();
  updated.lookups.push({date: '2026-12-06', evc_code: 55, evc_name: 'Fixture woodland'});
  ping.setSource(updated);
  await vm.runInContext('poll()', ping.context);
  assert.equal(ping.messages.length, 3, 'one summary to each allowlisted player origin');
  for (const {message} of ping.messages) {
    assert.equal(message.type, 'gs-evc-snapshot', 'a snapshot update is not an individual live lookup');
    assert.equal(message.total, 4);
    assert.ok(!('lookups' in message), 'only aggregate counts leave the helper');
    assert.ok(!('council' in message), 'no invented council attribution');
  }
  ping.setOffline(true);
  await vm.runInContext('poll()', ping.context);
  assert.equal(ping.messages.length, 3);
  assert.match(ping.node('snapshot-status').textContent, /Last snapshot published 6 Dec 2026/);
  console.log('PASS: snapshot field allowlist, counts, dates, studio fallback and aggregate-only notifications');
})().catch(error => {console.error(error); process.exitCode = 1;});
