// Runs the real campaign and enrolment attribution scripts without network calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const campaign = fs.readFileSync('gardens-that-give-back/index.html', 'utf8');
const enrolment = fs.readFileSync('enrol/index.html', 'utf8');
const inline = [...campaign.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(script => script.includes('enrol_src_offer'));
const attribution = enrolment.match(/const ENROL_SRC = \(function \(\) \{[\s\S]*?\}\)\(\);/)[0];
assert.ok(inline, 'Read the actual campaign attribution script');

function storage(initial = {}, denied = false) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { if (denied) throw new Error('Storage denied'); return values.get(key) || null; },
    setItem(key, value) { if (denied) throw new Error('Storage denied'); values.set(key, String(value)); }
  };
}

function visit({ previous = 'old-campaign', sessionDenied = false, localDenied = false } = {}) {
  const session = storage({ enrol_src: previous }, sessionDenied);
  const local = storage({}, localDenied);
  const context = vm.createContext({ sessionStorage: session, localStorage: local, Date, JSON });
  assert.doesNotThrow(() => vm.runInContext(inline, context));
  return { session, local };
}

function resolve(state, search = '') {
  const context = vm.createContext({
    sessionStorage: state.session, localStorage: state.local,
    Date, JSON, URLSearchParams, location: { search }
  });
  return vm.runInContext(attribution + '\nENROL_SRC;', context);
}

for (const previous of ['old-campaign', 'threeneatthings', '']) {
  const state = visit({ previous });
  assert.equal(state.session.values.get('enrol_src'), 'findmyevc');
  assert.equal(JSON.parse(state.local.values.get('enrol_src_offer')).src, 'findmyevc');
  assert.equal(resolve(state), 'findmyevc', 'Indirect navigation retains the newly visited offer');
}

const current = visit();
assert.equal(resolve(current, '?src=explicit-campaign'), 'explicit-campaign');
assert.equal(resolve(current, '?ref=threeneatthings'), 'threeneatthings');
assert.equal(resolve(current, '?src=first&ref=second'), 'first');

const localDenied = visit({ localDenied: true });
assert.equal(resolve(localDenied), 'findmyevc', 'Session attribution survives denied local storage');

const sessionDenied = visit({ sessionDenied: true });
assert.equal(JSON.parse(sessionDenied.local.values.get('enrol_src_offer')).src, 'findmyevc',
  'Denied session storage must not prevent the independent persistent tag');
// A later session can still read the fallback written during the campaign visit.
assert.equal(resolve({ session: storage(), local: sessionDenied.local }), 'findmyevc');
visit({ sessionDenied: true, localDenied: true });

const expired = JSON.stringify({ src: 'findmyevc', at: Date.now() - 31 * 864e5 });
assert.equal(resolve({ session: storage(), local: storage({ enrol_src_offer: expired }) }), '');

console.log('PASS campaign replaces stale session attribution, keeps explicit src/ref priority, writes storage independently and respects the 30-day fallback');
