# Establishment and measurement

Adopted 29 Nov 2026. Public version: `/how-it-works.html`.

## The gap this closes

Method v1 scores what is present: species counts, layers, features, evidence. Recorded the
way installs have been recorded so far, a garden reaches most of its score on planting day.
Imported soil was scored as healthy soil, a dug basin as working water function, a tube-stock
tree as canopy. None of that is false about the install, but none of it is yet true about how
the garden functions. Because a new garden starts near its ceiling, growing in has almost
nowhere to show.

The fix is in **how inputs are recorded**, not in the v1 method. The v1 engine, its weights
and every existing garden's score are unchanged. Existing records keep their scores (standing
rule) and are re-measured under these rules at their next visit.

## Rule 1: measured, not installed (from 29 Nov 2026)

For any record created or re-measured from this date, these inputs come from field checks on
the day, never from what was imported, built or planted.

### Soil health (`soil_water.soil_health_score`, 0–5): one point per check passed

1. **Drainage:** a tin can with both ends cut off is pushed 5 cm into the soil and filled with
   2–3 cm of water. It drains within 10 minutes.
2. **Crumb:** a spadeful of topsoil (top 15 cm) breaks into crumbs, not clods or powder.
3. **Life:** 3 or more earthworms in that spadeful.
4. **Mulch breaking down:** at the mulch–soil line there is dark humus or white fungal threads.
5. **Roots:** living roots run through the top 15 cm.

### Water function (`soil_water.water_function_score`, 0–5): one point per check passed

1. In heavy rain, no water runs off out of the garden.
2. Water from a roof, path or paving is directed into the garden.
3. Any dip, basin or swale empties within 24 hours, with no standing water after a day.
4. At least 90% of the soil surface is covered by mulch or plants.
5. The garden has gone 4 or more weeks of summer without extra watering.

An unchecked item scores 0 until it is checked. Record each answer as `true`, `false` or
`null` (not yet checked) in the establishment block, and set the score to the count of `true`.

### Canopy cover (`biodiversity.canopy_cover_pct_current`)

The share of the garden area under the foliage of plants taller than about 2 m, measured on
the day. Newly planted trees are 0% until they shade something.

### Fauna sightings (`habitat.fauna_sightings[].verified`)

A sighting is `verified: true` only when it is identified, to species or to a named group a
photo supports (for example *Common Brown butterfly* or *blue-banded bee*). "Insects",
"butterflies" or "birds" are recorded with `verified: false` until identified. iNaturalist
research-grade observations are the preferred evidence.

### Fauna record badge

The *Fauna Record* badge needs `evidence.has_fauna_record: true`: an actual record such as an
iNaturalist project or a dated log. A single sighting earns *Fauna Active* only. Fixed in
`js/badge-engine.js` and `scripts/sync_registry.py` the same day.

### Known v1 limitation, kept on purpose

Structural layers still count **planted** layers, so a tube-stock tree counts as a canopy layer.
The establishment block records layer cover separately so the difference is visible. Changing
the count would rewrite existing stewards' scores. It belongs to the v2 method, after calibration.

## Rule 2: the establishment block

Every new install carries an `establishment` block, shown on its profile by
`js/reg-establishment.js` and **not** used by the v1 score. It is the evidence base for the
v2 *Performance* measure. No v2 figure is quoted anywhere until calibrated (standing rule).

```json
"establishment": {
  "planted_date": "Nov 2026",
  "area_sqm": 6.25,
  "plants_planted": 65,
  "density_per_sqm": 10.4,
  "planting": [ { "name": "Viola hederacea", "common": "Native Violet", "qty": 10, "local_indigenous": true } ],
  "observations": [
    {
      "date": "2026-11-29", "type": "baseline", "label": "Baseline at planting",
      "plants_alive": 65,
      "cover_pct": { "canopy": 0, "shrub": null, "ground": null, "bare": null },
      "soil_checks":  { "drainage": null, "crumb": null, "life": null, "mulch_breaking_down": null, "roots": null },
      "water_checks": { "no_runoff": null, "hard_surface_directed": null, "basin_empties_24h": null, "covered_90pct": null, "no_summer_watering_4wk": null },
      "self_sown": [],
      "photo": "Fixed-point photo 1",
      "notes": ""
    }
  ]
}
```

- **Abundance:** `planting` records quantity per species, so one plant and fifty are no longer
  the same entry. v1 still scores species counts; abundance and density feed v2.
- **Survival:** `plants_alive / plants_planted` at each visit. The most honest early number.
- **Self-sown:** indigenous seedlings that arrived or germinated on their own, by name. This is
  the strongest sign a garden is establishing.
- **Cadence:** baseline at planting, then 3, 6 and 12 months, then yearly, with a photo from the
  same fixed point each time.
- **Growth measurements (each visit):** `observations[].measurements` — per species: `alive`,
  mean `height_m`, mean `spread_m`, `growth_form` (tree | large_shrub | shrub | climber |
  grass_tussock | groundcover | …) and `provenance` (indigenous | native_nonlocal |
  exotic_benign | exotic_weed). Plus `rooting_volume_m3`, `organic_matter` (low | moderate |
  high) and `chemical_free` when known. On planting day, measurements can wait for the
  3-month visit; plants have not done anything yet.
- **Site envelope (once, at baseline):** `establishment.site_envelope` — `substrate_class`
  (in_ground | raised_deep | raised_shallow | container), `vertical_envelope_m` (clear height
  above the bed), `tenure` (owner | renter | institutional), `permission_scope`, `network_types`.

## How growth reaches a score (v2, shadow only)

`v2/from_establishment.js` turns the latest observation into the v2 shadow engine's inputs:
measured spread and height become leaf area; layer cover becomes occupied strata (threshold
H-121 in the locale pack); soil checks feed soil biota. So a garden that grows in moves on its
own, with nothing re-asserted. Run `node v2/run_shadow.js --establishment data`: gardens
missing site-envelope facts are listed with their gaps and skipped, never guessed.
`node v2/test_from_establishment.js` checks on a synthetic record that measured growth raises
contribution and closes the opportunity gap. **Shadow only:** no v2 figure is quoted anywhere
until H-101 calibration passes (standing rule).

## Rule 4: newly planted gardens are recognised

A garden planted in the last 12 months is recorded as **newly planted**. Its score is a
planting-day baseline, and it is measured again at 3, 6 and 12 months.

- **Self-enrolment** (`/enrol/`, step 3 "Your garden size & age"): the steward must choose
  *Newly planted*, *Established* or *Both* (new planting in an established garden), plus an
  optional month. Sent as `planting_stage` and `planted_month`.
- **Self-enrolment soil and water questions** ask how many of the five field checks pass
  (points 0/2/3/5/6/8 for soil, 0/1/3/4/6/7 for water). `promote_submission.py` maps them back
  to 0–5 for submissions from `RAMP_FIELD_CHECKS_FROM` (2026-11-29); older rows keep the old
  mapping. The canopy question asks for canopy that shades today.
- **Assessment file** (`docs/templates/assessment.newly-planted.example.json`): `field_checks`
  sets soil and water as counts of `true` (setting `soil_water.*` directly as well is refused);
  a `planting` section builds the `establishment` block; `identified: false` sightings are never
  verified. A newly planted garden gets `trajectory: "Newly Planted"`.
- **Record:** `establishment.stage` (`newly_planted` | `established` | `mixed`),
  `establishment.newly_planted`, `establishment.planted_date`.
- **Profile:** `js/reg-establishment.js` shows a *Newly planted · baseline score* tag for 12
  months from `planted_date`, then drops it automatically. The establishment record stays.
- **Signs:** a newly planted garden's sign says so, and calls the score a baseline.

### Backend change needed (Apps Script, not yet deployed)

The live enrolment deployment ignores the two new fields until this is added to
`handleEnrolment` in the deployed code, after the `enrol_src` column (AP):

```js
// Additive AQ/AR: planting stage (docs/establishment-and-measurement.md).
if (sheet.getMaxColumns() < 44) sheet.insertColumnsAfter(sheet.getMaxColumns(), 44 - sheet.getMaxColumns());
if (!sheet.getRange(1, 43).getValue()) sheet.getRange(1, 43).setValue('planting_stage');
if (!sheet.getRange(1, 44).getValue()) sheet.getRange(1, 44).setValue('planted_month');
var plantingStage = ['newly_planted', 'established', 'mixed'].indexOf(payload.planting_stage) !== -1 ? payload.planting_stage : '';
var plantedMonth  = /^\d{4}-\d{2}$/.test(String(payload.planted_month || '')) ? payload.planted_month : '';
```

and, straight after the `sheet.appendRow([...]);` call:

```js
sheet.getRange(sheet.getLastRow(), 43, 1, 2).setValues([[plantingStage, plantedMonth]]);
```

(written by position, so it lands in AQ/AR whatever the deployed row length). Then deploy a new version of the enrolment deployment. Until then, ask the stage at
verification and put it in the assessment file's `planting` section.

## Rule 3: self-verification is disclosed

Until the Registry has an independent assessor network, Gardener & Son verifies gardens it
designed and installed. That is stated, not hidden: `/how-it-works.html#verification` explains
it, and every profile and directory card shows its verification label (`G&S Verified`,
`Site Visit`, `Photo Verified`, council-verified). The per-profile "Self-verified" notice was
removed on 29 Nov 2026 at Tyson's direction (decisions-log). When a council guide, another
designer or a funded assessor verifies a garden, `verifier` is set and the record names them.

## Pending

- `ER-AU-VIC-WHI-KTE-001` (Forest Hill) carries an "Insects (unspecified)" sighting marked
  verified, taken from the council G4W report. Under Rule 1 it would not be verified (−1 point).
  Left unchanged under the no-rewrite rule; review with the steward at next contact.
- Re-measure existing G&S installs under Rule 1 at their next visit.
