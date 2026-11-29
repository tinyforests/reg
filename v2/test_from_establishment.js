// Shadow adapter test on a SYNTHETIC record (not a real garden). Publishes nothing.
'use strict';
const assert = require('assert');
const { fromEstablishment } = require('./from_establishment.js');
const { scoreV2 } = require('./reg-score-v2.js');
const L = require('./locales/AU-VIC.json');

const base = {
  garden_id: 'ER-TEST-SYNTHETIC-0001', garden_name: 'Synthetic test bed',
  biodiversity: { indigenous_species_current: 3 },
  habitat: { has_water_feature: true, habitat_nodes: 2 },
  establishment: {
    area_sqm: 6, site_envelope: { substrate_class: 'in_ground', vertical_envelope_m: 8, tenure: 'owner' },
    observations: [{ date: '2026-11-29', type: 'baseline', cover_pct: { canopy: 0, shrub: 10, ground: 20 },
      soil_checks: { life: false }, rooting_volume_m3: 1.5, organic_matter: 'moderate', chemical_free: true,
      measurements: [
        { name: 'A', growth_form: 'shrub', provenance: 'indigenous', alive: 3, height_m: 0.3, spread_m: 0.3 },
        { name: 'B', growth_form: 'groundcover', provenance: 'indigenous', alive: 10, height_m: 0.05, spread_m: 0.15 },
        { name: 'C', growth_form: 'tree', provenance: 'native_nonlocal', alive: 1, height_m: 0.6, spread_m: 0.2 }] }]
  }
};
const grown = JSON.parse(JSON.stringify(base));
grown.establishment.observations.push({ date: '2027-11-29', type: 'visit', cover_pct: { canopy: 15, shrub: 40, ground: 70 },
  soil_checks: { life: true }, rooting_volume_m3: 1.5, organic_matter: 'high', chemical_free: true,
  measurements: [
    { name: 'A', growth_form: 'shrub', provenance: 'indigenous', alive: 3, height_m: 1.0, spread_m: 0.9 },
    { name: 'B', growth_form: 'groundcover', provenance: 'indigenous', alive: 9, height_m: 0.08, spread_m: 0.5 },
    { name: 'C', growth_form: 'tree', provenance: 'native_nonlocal', alive: 1, height_m: 2.5, spread_m: 1.2 }] });

const a0 = fromEstablishment(base, L), a1 = fromEstablishment(grown, L);
assert.ok(a0.usable && a1.usable, 'both usable');
assert.strictEqual(a0.observation.strata_occupied, 2);
assert.strictEqual(a1.observation.strata_occupied, 3);
assert.strictEqual(a1.observation.years_of_records, 1);
const s0 = scoreV2(a0, L), s1 = scoreV2(a1, L);
assert.ok(s1.ecological_contribution > s0.ecological_contribution, 'growth raises contribution');
assert.ok(s1.ecological_performance >= s0.ecological_performance, 'growth does not lower performance');
assert.ok(s1.latent_opportunity < s0.latent_opportunity, 'growth closes the opportunity gap');
// Missing envelope is blocking, never guessed:
const noEnv = JSON.parse(JSON.stringify(base)); delete noEnv.establishment.site_envelope;
const g = fromEstablishment(noEnv, L);
assert.ok(!g.usable && g.gaps.includes('site_envelope.substrate_class'));
console.log('PASS establishment adapter: measured growth reaches v2; gaps block, never guessed');
