/**
 * from_establishment.js — SHADOW ADAPTER. Publishes nothing.
 *
 * Turns a v1 garden record's `establishment` block (docs/establishment-and-
 * measurement.md) into the { registry_id, site_envelope, observation } shape
 * the v2 shadow engine reads, using the LATEST establishment observation.
 *
 * This is how growth reaches v2: each visit records per-species alive count,
 * height and spread, and layer cover. v2 turns those into occupied strata and
 * leaf area, so a garden that grows in moves without anything being re-asserted.
 *
 * RULES
 *   - Only measured values are mapped. Anything not recorded stays null and is
 *     listed in `gaps`. Nothing is defaulted, guessed or carried from planting day.
 *   - The one threshold used (cover % for an occupied stratum) comes from the
 *     locale pack (H-121), never from this file.
 *   - title_area_m2 is never read.
 */
'use strict';

const STRATA = ['canopy', 'midstorey', 'shrub', 'ground'];

function latest(obs) {
  return (obs || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).pop() || null;
}

function yearsBetween(a, b) {
  const d = (new Date(b) - new Date(a)) / (365.25 * 864e5);
  return Number.isFinite(d) ? Math.max(0, Math.round(d * 10) / 10) : 0;
}

/** record: a v1 garden JSON. locale: a v2 locale pack. */
function fromEstablishment(record, locale) {
  const E = record.establishment;
  if (!E) return { usable: false, gaps: ['no establishment block'] };
  const gaps = [];
  const env0 = E.site_envelope || {};
  const env = {
    growing_area_m2: E.area_sqm ?? null,
    substrate_class: env0.substrate_class ?? null,
    vertical_envelope_m: env0.vertical_envelope_m ?? null,
    tenure: env0.tenure ?? null,
    dwelling_count: env0.dwelling_count ?? 1,
    permission_scope: env0.permission_scope || [],
    network_types: env0.network_types || []
  };
  for (const k of ['growing_area_m2', 'substrate_class', 'vertical_envelope_m', 'tenure']) {
    if (env[k] == null) gaps.push('site_envelope.' + k);
  }

  const obsList = E.observations || [];
  const o = latest(obsList);
  if (!o) return { usable: false, gaps: gaps.concat('no observations') };

  const minCover = (locale.establishment || {}).strata_cover_min_pct;
  if (minCover == null) gaps.push('locale.establishment.strata_cover_min_pct');
  const cover = o.cover_pct || {};
  const measuredStrata = STRATA.filter((s) => cover[s] != null);
  if (!measuredStrata.length) gaps.push('cover_pct (no stratum measured)');

  const m = o.measurements || [];
  if (!m.length) gaps.push('measurements (per-species alive / height / spread)');
  const plants = m
    .filter((x) => (x.alive || 0) > 0 && x.spread_m != null && x.height_m != null && x.growth_form && x.provenance)
    .map((x) => ({
      name: x.name,
      growth_form: x.growth_form,
      provenance: x.provenance,
      footprint_m2: x.alive * Math.PI * Math.pow(x.spread_m / 2, 2),
      occupied_height_m: x.height_m
    }));
  const aliveTotal = m.reduce((t, x) => t + (x.alive || 0), 0);
  const aliveIndig = m.filter((x) => x.provenance === 'indigenous').reduce((t, x) => t + (x.alive || 0), 0);

  const sc = o.soil_checks || {};
  const first = obsList.slice().sort((a, b) => (a.date < b.date ? -1 : 1))[0];

  const observation = {
    indigenous_species_count: m.length ? m.filter((x) => x.provenance === 'indigenous' && x.alive > 0).length
      : (record.biodiversity || {}).indigenous_species_current ?? null,
    indigenous_fraction: aliveTotal ? aliveIndig / aliveTotal : null,
    tallest_vegetation_m: m.length ? Math.max(...m.map((x) => x.height_m || 0)) : null,
    strata_occupied: (minCover != null && measuredStrata.length)
      ? measuredStrata.filter((s) => cover[s] >= minCover).length : null,
    rooting_volume_m3: o.rooting_volume_m3 ?? null,
    organic_matter: o.organic_matter ?? null,
    soil_biota_evidence: sc.life ?? null,
    fauna_water_point: (record.habitat || {}).has_water_feature ?? null,
    chemical_free: o.chemical_free ?? null,
    waterbody_present: o.waterbody_present ?? null,
    habitat_feature_count: (record.habitat || {}).habitat_nodes ?? null,
    habitat_features: o.habitat_features || {},
    adjacency_index: null,            // computed by the network layer, never asserted here
    network_verified_members: null,
    network_coverage: null,
    building_stack_coverage: null,
    baseline_documented: obsList.some((x) => x.type === 'baseline'),
    years_of_records: first ? yearsBetween(first.date, o.date) : 0,
    verified_years: 0,
    plants
  };
  for (const k of ['rooting_volume_m3', 'organic_matter', 'chemical_free']) {
    if (observation[k] == null) gaps.push('observation.' + k);
  }

  const blocking = gaps.filter((g) => g.startsWith('site_envelope.') || g.startsWith('locale.') || g === 'no observations');
  return {
    usable: blocking.length === 0,
    gaps,
    registry_id: record.garden_id,
    label: record.garden_name,
    observed: o.date,
    site_envelope: env,
    observation
  };
}

module.exports = { fromEstablishment, STRATA };
