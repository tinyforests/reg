# Decisions Log

The long-term institutional memory of the Registry. Every meaningful product, scoring, naming, schema, or design decision gets an entry here.

**Entry order: reverse chronological. Newest at the top.**

## Entry template

```
## YYYY-MM-DD — [decision title]

**Decision:** What was decided, in one or two sentences.

**Reason:** Why this decision was made. What problem it solves, what alternative it replaces, what risk it manages.

**Files affected:** Concrete paths.

**Notes:** Optional — caveats, links, follow-up items.
```

---

## 2026-11-18 — Infrastructure Victoria deck and evidence dashboard

**Decision:** Add a 15-slide deck and an evidence dashboard for the 19 Nov 2026 Infrastructure Victoria meeting under `decks/infrastructure-victoria/`. The deck pairs the building energy rating with the unrecorded garden layer, then presents the score as serving two avenues: a legible rating for institutions, and steward participation through badges and a visible next tier.

**Reason:** IV's audience is state infrastructure policy, not a council program, so the frame is the missing measurement layer for land cleared for development, with the baseline-to-now record as the proof. Both pages fetch `data/registry.json`, each garden's data file and `data/species.json`, and recompute pillars and estimated baselines with `js/reg-score.js`; an embedded snapshot dated 16 Nov 2026 is the fallback and is labelled as such. Every figure is tagged measured or derived; nothing is modelled, and no v2 figure appears.

**Files affected:** `decks/infrastructure-victoria/deck.html`, `decks/infrastructure-victoria/dashboard.html`, `docs/registry-figures.md`, `docs/decisions-log.md`.

**Notes:** Development is framed as a record-keeping gap; the deck states that canopy and native vegetation controls apply on some sites. Verification is reported as it stands (studio-verified or site visit, none independent).

---


## 2026-11-06 — Blend the fuller council explanation into Merri-bek

**Decision:** Expand the Merri-bek detail page with the Yarra Ranges page’s continuing-record explanation, steward participation, feature maturity, detailed pillars and tiers, data delivery, privacy and evaluation checkpoints. Retain the user’s exact opening, proposed 20-garden cohort and AfN distinction.

**Reason:** Give Merri-bek one complete follow-up resource without importing another council’s programmes, stale figures or unsupported assurances. Whole-register figures fetch the canonical ledger and species catalogue with dated computed fallbacks; the dashboard remains explicitly illustrative.

**Files affected:** `decks/merri-bek/detail.html`, `decks/merri-bek/dashboard.html`, `docs/decisions-log.md`.

**Navigation:** Add Presentation and Detail links beside the dashboard theme button, using the same button styling, as requested.


## 2026-11-05 — Complete Merri-bek demonstration geography and copy

**Decision:** Replace all inherited municipality names, suburbs, sites, waterways, IDs, source claims and geography in the Merri-bek dashboard. Use the Victorian Government Merri-bek LGA polygon (ABS 24700), indicative local nature-site centres and generalised creek lines, with fictional garden locations inside the boundary. Keep every stored ecological score, count, assessment date, comparison input and scenario attribute distribution unchanged. Spatial distance/connectivity calculations update to match the new demonstration positions.

**Reason:** Tyson requested a complete local reskin while retaining the numbers and full dashboard functionality. Retained figures cannot be attributed to Merri-bek Council: label them illustrative, separate programme references from numeric inputs, and distinguish the example 30% by 2040 canopy scenario from Council’s published 29% by 2050 target. Legacy example pillar allocations remain explicitly distinguished from the current Registry method. No canonical garden record or scoring engine changes.

**Files affected:** `decks/merri-bek/dashboard.html`, `decks/merri-bek/detail.html`, `docs/decisions-log.md`.

**Notes:** The detail page opening uses Tyson’s supplied continuing-record wording verbatim. Local nature references: Council Gardens for Wildlife guide, Nature Plan and Urban Forest Strategy pages. Nature-site shapes and creek lines are presentation geometry, not surveyed boundaries. Garden records use `DEMO-MERRI-` IDs and are not participants. The proposed pilot remains 20 gardens; the demonstration scenario sizes are retained.

---


## 2026-11-05 — Retain the full Boroondara dashboard for the Merri-bek demonstration

**Decision:** At Tyson’s explicit request, replace the reduced Merri-bek dashboard with the complete Boroondara dashboard: same dataset, Leaflet geography, layers, controls, calculations and scenarios. Reskin the title and introduction for Merri-bek; retain source labels and prominently identify the Boroondara illustrative dataset. The demonstration’s original cohort assumptions are distinct from the proposed 20-garden Merri-bek pilot.

**Reason:** Show the complete council dashboard experience while avoiding a false claim that its example records or municipal statistics describe Merri-bek.

**Files affected:** `decks/merri-bek/dashboard.html`, `decks/merri-bek/detail.html`, `docs/decisions-log.md`.

---

## 2026-11-05 — Merri-bek council follow-up and proposed 20-garden pilot

**Decision:** Adapt the Boroondara dashboard visual structure into a Merri-bek follow-up pack, with a pilot/method page. Separate current ledger evidence from the proposed 20-garden cohort; retain unknown condition and network outcomes rather than generating illustrative garden records. Fetch municipal totals from the ledger, exclude demo records and label the dated fallback.

**Reason:** Follow-up to the Merri-bek meeting and its question about Accounting for Nature. Explain that the Registry score is not an Econd or an AfN-certified account, and retain the existing council consent and commercial-separation commitments. A context map carries no household locations. Pilot scope, costs and timing are proposals, not Council commitments.

**Files affected:** `decks/merri-bek/dashboard.html`, `decks/merri-bek/detail.html`, `docs/decisions-log.md`.

**Notes:** No scoring, schema or garden data changes. Other council conversations remain exploratory, without implied endorsement. Email correspondence remains outside public pages. Existing council pages were not rewritten; their older AfN/privacy wording needs separate review before reuse.


**Publication:** Retain the existing Merri-bek meeting deck already published on production. Publish the dashboard and method/pilot page alongside it.

---

## 2026-09-30 — Swap basemap tiles from CARTO to keyless Esri light/dark gray canvas

**Decision:** Replaced the CARTO basemap tiles (`basemaps.cartocdn.com/light_all`, `light_nolabels`, `dark_all`) with Esri's public Light/Dark Gray Canvas (`server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base` and `World_Dark_Gray_Base`) across every public map. Capped `maxNativeZoom: 16` (Esri Canvas's deepest native level) so deeper zooms upscale rather than 404, and updated tile attribution to Esri.

**Reason:** CARTO began requiring an API key for anonymous basemap tiles, so every map rendered an "API KEY REQUIRED" watermark — most visibly the corridor map on all garden profiles. Esri's Gray Canvas is keyless (same provider family already used for `World_Imagery` in `reg-spatial.js`), preserves the minimal light/muted aesthetic, and needs no key committed to the public repo. OSM standard tiles were rejected as too colourful for the brand; Stadia/Mapbox require keys.

**Files affected:** all 24 `gardens/*/index.html`, `js/reg-precise-map.js`, `assess.html`, `yield-demo.html`, `live.html`, `decks/boroondara/dashboard.html`, `docs/decisions-log.md`.

**Notes:** Tile path order differs (Esri is `{z}/{y}/{x}`, no `{s}`/`{r}`). The private admin-map generator `scripts/gen_admin_map.py` still emits a CARTO `dark_only_labels` overlay — left as-is because it produces a git-ignored local file, not a public surface; convert to `World_Dark_Gray_Reference` if that watermark ever matters. Esri Canvas attribution is owed and now set on the layers that show an attribution control.

---

## 2026-09-24 — Refresh the live demand dashboard automatically

**Decision:** Fetch the lookup sheet every minute while the page is visible, and on returning to the page or reconnecting. Preserve the last successful figures on refresh failure and only advance “Refreshed” after a successful fetch.

**Reason:** The dashboard previously fetched once but labelled itself live. Filter changes also advanced the timestamp without fetching. Bound requests to 20 seconds and retry failures automatically.

**Files affected:** `live.html`, `scripts/test_live_refresh.js`, `docs/decisions-log.md`.

---

## 2026-09-17 — Rename rating tiers; separate performance from registration

**Decision:** Renamed three of the six rating tiers, keeping all score bands and thresholds unchanged:
`Basic Garden` → **Foundation Garden** (0–20); `Registered Ecological Garden` → **Rich Habitat Garden** (61–80); `High Habitat Garden` → **Ecosystem Garden** (81–90). `Habitat Garden` (21–40), `Ecological Garden` (41–60) and `Urban Biodiversity Node` (91–100) are unchanged. Also rewrote the `nextLevelFromScore()` benefits strings to describe ecological performance only — removing wording that implied a tier grants registration, "scoring system access", or a verification status.

**Reason:** A rating describes a garden's **measured ecological performance**; registration describes its **inclusion in the Registry**. "Registered Ecological Garden" conflated the two, implying a mid-band score conferred registration. The new names keep the two axes distinct. "Ecosystem Garden" is a performance label only and does not assert a self-sustaining ecosystem.

**Files affected:** Names only, numeric values/thresholds/scores/badges/yield untouched. Engines: `js/reg-score.js` (`ratingFromScore`, `nextLevelFromScore` + benefits copy), `js/reg-opportunities.js`, `scripts/sync_registry.py` (`RATING_BANDS`), `scripts/reg_opportunities.py`, `scripts/promote_submission.py`, `scripts/appsscript/Code.gs` (`KNOWN_TIERS` — **needs Apps Script redeploy**). Stored labels: `data/*.json` + `data/registry.json` rating snapshots. Surfaces: all `gardens/*/index.html` (`LEVEL_TIERS`, `visionText`), `index.html` (`HOME_TIERS`), `registry.html`, `yield-demo.html`, `docs/self-enrolment-ramp-prototype.html`, decks (Boroondara/Whitehorse), `emails/`. Docs: `scoring-methodology.md`, `data-schema.md`, `current-state.md`.

**Notes:** Factual lowercase "registered ecological garden" and garden typologies were preserved (not every occurrence was replaced). Historical decision-log entries retain the old tier names by design. `reg_score.py` carries no tier names (totals only). Parity: `test_parity.py` 28/0; `test_opportunities_parity.py` has a **pre-existing** failure unrelated to this change (`data/foresthillk.json` has `canopy_cover_pct_current: null`, which trips `_next_threshold` — fails identically before the rename).

---

## 2026-09-15 — Close the self-enrolment → registered gap

**Decision:** A self-enrolment is only removed from the public Provisional list once it is actually registered (`published_garden_id` assigned + in `registry.json`). Added a reconciliation check, hardened the Provisional view, and codified the promote pipeline so a verified submission can no longer fall between the two lists.

**Reason:** Marking `review_status = verified` in the Submissions sheet ejected a row from the Provisional tab (which excluded `verified`) but did nothing to register it — no `garden_id`, no `registry.json` entry. Verified-but-unpublished rows became invisible on both the provisional and registered lists. The first two self-enrolments (Harry Street, The Refuge) were lost this way. `verified` was overloaded, there was no verified-but-unpublished state, and `pull_live_records.py` can only refresh gardens already in the registry (it cannot discover new ones).

**Files affected:**
- reg: `registry.html` (PROV_EXCLUDE no longer contains `verified`; a verified row without `published_garden_id` stays visible, flagged), `scripts/reconcile_submissions.py` (new), `scripts/promote_submission.py` (new), `scripts/appsscript/Code.gs` (new `set_published_id` admin action — **needs manual redeploy**), `docs/self-enrolment-to-registered.md` (new runbook).

**Notes:** Ramp answers are point-bands, not raw figures, so `promote_submission.py` reconstructs canonical inputs as mid-band values marked `TO CONFIRM` — confirm against the site visit before treating a score as final. Harry Street was registered by hand before this; run `set_published_id` (after redeploy) or set its `published_garden_id` manually so reconcile stops flagging it. The Refuge (SUB-1785920220843-UQVX6) is still in the gap — promote it next.

---

## 2026-09-05 — Original-vegetation lookups use pre-1750 data (VIC = NV1750, never NV2005)

**Decision:** G&S EVC / original-vegetation lookups query **pre-1750 / pre-clearing** vegetation, never the extant layer. In Victoria that is DEECA **NV1750_EVCBCS** (the pre-1750 modelled EVC NatureKit shows), not NV2005_EVCBCS (the extant/2005 remnant layer). EVC is Victoria-specific; other states have their own pre-1750 layers (NSW SVTM 1750 PCT, QLD pre-clear RE, WA Beard, SA pre-European), all falling through to NVIS 7.0 pre-1750 MVS nationally — see `/jurisdiction/PRE-1750-ENDPOINTS.md`.

**Reason:** NV2005 maps only vegetation still present in 2005. Over cleared suburban lots — almost every registered garden and almost every lookup — it has no polygon, so tools fell through to a bbox fallback (nearest-centroid or, worse, the majority-vote urban fallback added in findmyevc commit `8ece90d`) and returned a regional-dominant EVC that didn't match NatureKit. NV1750 has full statewide coverage, so an exact point-in-polygon always resolves the correct original community. It is also the ecologically correct source: G&S plants *to* the pre-clearing EVC, so that is the value that should drive plant lists and Registry context.

**Files affected:**
- reg: `jurisdiction/adapters/vic.js` (EVC_LAYER), `assess.html`, `docs/self-enrolment-ramp-prototype.html`, `scripts/sync_registry.py`, `AGENTS.md`, `jurisdiction/PRE-1750-ENDPOINTS.md`.
- findmyevc.com (`findyourevc` repo): `assets/config.js`.
- findmyecologicalgarden.com (`super-barnacle` repo): `evc-fetch.js`.

**Notes:** The Registry's batch `evc` correction used the street-level coords in `data/private/coords.json`, so a garden on an EVC boundary may need its exact-parcel value confirmed; live lookups (assess.html + both discovery sites) geocode precisely. Loose ends to tidy separately: a stale non-git copy at `~/Downloads/fmeg-project` (not deployed), and `super-barnacle/CLAUDE.md` is a mislabelled Village Rewards copy.

## 2026-08-13 — Magic-link profile claiming

**Decision:** Stewards claim their garden profile by entering their email in the bottom bar. The backend checks the email against three sources (Steward Emails sheet, Submissions sheet for published gardens, Claims sheet) and — if found — emails a one-use 30-minute magic link. Clicking it verifies the token server-side, marks the device in localStorage, and reloads in steward view. The old `verify_steward` flow (which required a prior opportunity claim) is replaced entirely.

**Reason:** The old flow was a broken prerequisite chain — a steward could only unlock their profile if they had already submitted an opportunity claim, which most new stewards hadn't. The magic-link approach uses email ownership as proof of stewardship, which is simpler and more trustworthy. No passwords, no accounts, no new UI complexity.

**How it works:** `request_claim` in Code.gs generates a 32-char random token, stores it in a `Claim Tokens` sheet with a 30-min `expires_at`, and emails the link `ecologicalregistry.org/gardens/<slug>/?claim=<token>`. `verify_claim` validates token (exists, right garden, not used, not expired), marks used, returns the steward's email. The client (`reg-identity.js` `handleClaimParam`) detects the `?claim=` URL param on page load, verifies, calls `markSteward`, cleans the URL with `history.replaceState`, and reloads.

**G&S gardens (manual step required):** The 15 existing verified gardens were added manually by Tyson — their steward emails are not in the Submissions or Claims sheets. To enable magic-link claiming for those stewards, add a row to the `Steward Emails` tab in the Sheet: `garden_id | steward_email | notes`. This tab is checked first by `isKnownSteward()`.

**Anti-enumeration:** `request_claim` always returns the same success message regardless of whether the email was found. Rate-limited to 3 requests per email per hour.

**Files affected:**
- `scripts/appsscript/Code.gs` — `isKnownSteward()`, `generateToken()`, `handleRequestClaim()`, `handleVerifyClaimToken()`; `doGet` router updated; `TOKEN_EXPIRY_MS`, `BASE_URL`, `CLAIM_TOKEN_HEADERS` constants added
- `js/reg-identity.js` — `handleClaimParam()` added; `mountStewardUnlock()` rewritten to use `request_claim`; `handleClaimParam` exported to global scope
- `gardens/*/index.html` — all 20 profiles: `handleClaimParam(R.garden_id)` called before `mountStewardUnlock`

**Deploy note:** Code.gs must be deployed as a new version in Apps Script before magic-link claiming will work. The `Steward Emails` and `Claim Tokens` tabs are created automatically on first use.

---

## 2026-08-12 — Privacy-first: steward names and precise coordinates removed from public profiles

**Decision:** All 20 garden profile pages now hide steward names and fuzz GPS coordinates for public visitors. Stewards who have claimed their profile on a device (via the unlock bar in `reg-identity.js`) see their name and precise location. Public visitors see `—` in the Steward field and a map pin offset by ~250m from the actual property.

**Reason:** Raised at a council meeting 12 Aug 2026. Prospective stewards — particularly those considering registering through a council program — should not have their names or home addresses publicly visible without explicit consent. The garden slug and name are already anonymised (no street numbers). This change extends that principle to the steward name field and the Leaflet map pin, which previously pointed exactly at the house.

**How it works:** `_publicCoords(lat, lng, gardenId)` in each profile template computes a deterministic ~250m offset from the garden ID hash. Offset is consistent (same every time, not random) so the approximate neighbourhood context is stable. Steward checking is via `isSteward(gardenId)` from `reg-identity.js` (localStorage-based device link, set after a successful claim). When a steward claims their profile, the page reloads and re-renders with precise coords and their name visible.

**Privacy gap (follow-up required):** The precise `lat`/`lng` values remain in the public garden JSON files in `/data/`. A determined reader can extract them from the raw files. The JS fuzzing protects the map rendering but not the underlying data. Follow-up: move precise coordinates to a private data file (e.g. `data/garden-addresses.json`, not committed to the public repo) and have the public JSONs store only approximate coords. This mirrors the existing plan for the admin address mapping.

**Activity log names (follow-up required):** `data/arundel.json` had a note referencing stewards by first name; changed to "stewards". A full sweep of all garden JSON activity log notes for embedded personal names is outstanding.

**Files affected:**
- `gardens/*/index.html` — all 20 profiles: `heroStewards` render conditional; `_publicCoords` function; `initCorridorMap` updated to use `displayLat`/`displayLng`; steward privacy panel HTML added
- `js/reg-identity.js` — unlock bar copy updated (privacy framing); button relabelled "Claim this profile"; post-unlock reloads page instead of fading bar
- `data/arundel.json` — one activity log note with steward first names sanitised
- `scripts/apply_privacy.py` — one-time migration script (keep for reference)

---

## 2026-05-25 — site_visit_badge: standardise badge ID; wire profile pages to canonical engines

**Decision:** Two related changes. (1) Site visit badge ID standardised to `site_visit_badge` in `badge-engine.js`. Previously the badge ID was `site_visit`, identical to the `evidence.verification_level` value it triggers on. (2) All 13 garden profile pages now load `js/reg-score.js` and `js/badge-engine.js` via `<script src>` instead of carrying inline engine copies. Backward-compat aliases (`result.level`, `badges.all`, `badges.vb`) added to the canonical engines so profile page render code needed no changes.

**Reason:** (1) Using the same string for a badge ID and a verification level value creates silent bugs — a lookup for `BADGE_DEFINITIONS['site_visit']` as a badge would resolve to the badge object, but `evidence.verification_level === 'site_visit'` is a separate field. The `_badge` suffix removes this ambiguity. No migration of garden JSON files was needed because no garden currently holds the site_visit badge (all current gardens are `gardener_and_son_verified`). (2) Thirteen inline engine copies meant a bug fix to `js/` had no effect on profile pages, and the inline copies contained two known-bad values: the old descending-order `nextLevel` bug and a moisture basin recommendation value of 6 (should be 2). Wiring to canonical engines fixes both automatically.

**Files affected:**
- `js/badge-engine.js` — BADGE_DEFINITIONS key and push call: `site_visit` → `site_visit_badge`; `.all` and `.vb` aliases added
- `js/reg-score.js` — `.level` alias added
- `gardens/*/index.html` (all 13) — inline engines removed, `<script src>` tags added, `BDEFS[]` replaced with `BADGE_DEFINITIONS[].name`
- `scripts/wire_profiles.py` — transformation script (kept for reference)
- `docs/scoring-methodology.md` — site_visit inconsistency resolved; stale bug notes removed
- `docs/decisions-log.md` — this entry

---

## 2026-05-25 — Python scoring engine and parity test harness added

**Decision:** `scripts/reg_score.py` written as a full Python port of `js/reg-score.js`. `scripts/test_parity.py` is a test harness that runs every garden JSON through both engines and asserts identical pillar scores and totals. `scripts/score_garden.js` is a Node bridge used by the Python harness to invoke the JS engine. All 13 garden JSONs pass (13/13).

**Reason:** `scoring-methodology.md` specified that a Python implementation should exist alongside the JS engine for build scripts and server-side use, and that both must produce identical scores. No Python file existed in the repo. The test harness ensures any future scoring change cannot silently diverge between the two implementations.

**Files affected:**
- `scripts/reg_score.py` — Python scoring engine
- `scripts/score_garden.js` — Node bridge for parity testing
- `scripts/test_parity.py` — parity test harness
- `docs/scoring-methodology.md` — updated implementation alignment section, removed stale bug notes (nextLevel fixed 2026-05-20, amphibian_active renamed 2026-05-25)
- `docs/pending-work.md` — scoring consolidation item updated
- `docs/decisions-log.md` — this entry

**Notes:** `_js_round()` in `reg_score.py` matches JavaScript's `Math.round` (round half toward +infinity) rather than Python's default banker's rounding. For the current integer-input scoring values (soil 0–5, water 0–5), the rounding paths never hit exactly 0.5 so both behave identically — but the explicit implementation is there for correctness if non-integer inputs are ever introduced.

---

## 2026-05-25 — assess.html schema gaps fixed; badge engine fauna badge renamed

**Decision:** Seven missing identity fields added to `assess.html` (`typology`, `registry_role`, `trajectory`, `council`, `ward`, `lga`, `target_score`). The output JSON now includes engine-computed snapshot fields (`rating`, `upgrade_potential`, `points_available`, `yield`). `fauna_sightings` now produces N entries when fauna count > 1 (was always producing exactly one). `target_score` field replaces hardcoded value 82. In `badge-engine.js`, the `amphibian_active` badge is renamed "Fauna Active" — the trigger fires on any verified fauna sighting, not specifically amphibians, so the name was misleading.

**Reason:** A garden record pasted from `assess.html` was missing fields required by the registry list page and profile pages, requiring manual calculation before a garden could be added to `data/`. The fauna cap at 1 entry silently undercounted fauna diversity and capped fauna scoring. The badge name "Amphibian Active" implied a species filter that did not exist; renaming to "Fauna Active" makes the actual trigger condition explicit. The `amphibian_active` badge ID is preserved to avoid breaking existing badges arrays in garden JSONs.

**Files affected:**
- `assess.html` — identity fields added to form and `buildRecordFromForm()`; `populateFormFromRecord()` updated; `renderLive()` augments JSON output with computed snapshot; target display made dynamic
- `js/badge-engine.js` — `amphibian_active` badge name updated to "Fauna Active", description updated
- `docs/pending-work.md` — schema-gap items and fauna bug marked resolved; badge engine items updated
- `docs/decisions-log.md` — this entry

**Notes:** `upgrade_potential` and `points_available` are output as `100 - score`. This is an approximation; the precise figure in garden JSONs sometimes differs slightly from this formula (manually set based on available specific upgrades). The assess tool output is a starting point; values should be reviewed before adding to the registry. The record-shape mismatch listed in pending-work for the badge engine was investigated and found to be a documentation error — the badge engine correctly reads the nested `record.biodiversity.*` shape, which matches all garden JSONs.

---

## 2026-05-21 — Parring Road (4/17) promoted from design proposal to installed; renamed Parring Stepping Stone

**Decision:** `data/parringroad.json` updated from design-proposal placeholder to an installed-garden record for the front bed at 4/17 Parring Road, Balwyn. Garden renamed "Parring Stepping Stone" (`garden_name` only; `garden_id` ER-AU-VIC-BAL-PRD-001 and all file paths unchanged). Score advances from 11 (design-proposal stub) to 42. Rear garden installation remains pending and is not scored.

**Reason:** Front bed installation completed May 2026. 11 species planted, 9 Victorian indigenous (81.8%), establishing groundcover, grass and shrub layers. Habitat rocks and thick mulch applied. The original design-proposal record had all-zero biodiversity, soil and habitat values; those are now replaced with assessed values.

**Key scoring decisions:**
- `water_function_score: 3` — thick mulch blend in a shallow exposed front bed is a genuine moisture-retention intervention, not cosmetic. Scored at 3/5 rather than 2/5.
- `indigenous_dominant: true` — 9 of 11 species are Victorian indigenous (81.8% > 70% threshold). *Brachyscome multifida* 'Pink Form' counted on base-species principle, consistent with how cultivars are treated elsewhere in the registry (e.g. *Themeda triandra* 'True Blue'). *Casuarina glauca* prostrate excluded (NSW/QLD coastal, not Victorian indigenous).
- Adjacent registered garden distance set to 60m (3/11 Parring Road, ER-AU-VIC-BAL-001) — same street, a few doors apart. The Maranoa Gardens park distance (150m) is separate.

**Files affected:**
- `data/parringroad.json` (full update: values, species list, milestones, activity log, rating, yield, `zones[]` and `species_proposed[]` removed)
- `gardens/parringroad17/index.html` (title updated)
- `data/registry.json` (score, rating, status, badges, badge_count, points_available, garden_name, statistics)
- `docs/decisions-log.md` (this entry)

---

## 2026-05-21 — Wire assess.html to canonical engines; fix estimateBaseline recursion; fix moisture basin recommendation; fix adjacent-garden verification

**Decision:** Four related fixes applied together. (1) `assess.html` now loads its scoring and badge logic from `js/reg-score.js` and `js/badge-engine.js` via `<script src>`, replacing an inline copy that had diverged in three places. (2) `estimateBaseline` in `reg-score.js` was causing infinite recursion; a new `_rawScoreTotal` helper breaks the loop. (3) `buildRecommendations` in `reg-score.js` incorrectly reported +6 for "Install seasonal moisture basin"; the actual score impact is +2. (4) `getAdjacentGardens()` in `assess.html` was hardcoding `verified: true` for every adjacent garden regardless of whether the ID exists in `registry.json`; it now checks `_registryIds` (populated when the garden selector loads) and reflects actual registry membership.

**Reason:** (1) A fourth inline copy of the engines meant any change to `js/` silently wouldn't apply to `assess.html`. The copy had the old descending-iteration `nextLvl` bug (fixed in `reg-score.js` on 20 May 2026), the wrong moisture-basin value, and a divergent badge ID (`site_visit_badge` instead of `site_visit`). Wiring to the canonical files eliminates the divergence surface. (2) The recursion would stack-overflow in Node and was a latent browser bug; wiring assess.html to the canonical engine made fixing it necessary. (3) Overstating the moisture basin gain three-fold gave assessors incorrect prioritisation guidance. (4) Auto-verifying any entered ID silently inflated connectivity scores — a scoring integrity issue.

**Files affected:**
- `/js/reg-score.js` (`_rawScoreTotal` helper added; `estimateBaseline` updated; `buildRecommendations` moisture basin points corrected)
- `/assess.html` (inline engines replaced with `<script src>`; `renderLive()` API adapted; `getAdjacentGardens()` verification fixed)
- `/docs/pending-work.md` (five new High priority items added covering these bugs and schema-gap items)
- `/docs/decisions-log.md` (this entry)

**Notes:** The `estimateBaseline` recursion fix resolves the pending-work item of the same name. The inline-engine divergence and getAdjacentGardens bugs are resolved and can be removed from pending-work. The moisture basin bug covered both the inline copy (now deleted) and `reg-score.js` (now fixed). Schema-gap items for `assess.html` (#6, #8, #11, #12 in the audit) remain in pending-work for a separate session.

---

## 2026-05-20 — Fix nextLevel() bug; add Victoria Crescent; add Heathy Edge Habitat Garden typology

**Decision:** Three changes in one session. (1) `nextLevel()` in `reg-score.js` now iterates rating tiers in ascending order, returning the immediate next tier instead of the maximum tier above the score. (2) Victoria Crescent (Mont Albert, Whitehorse, score 42) added to the registry as garden #12. (3) "Heathy Edge Habitat Garden" added to the canonical typology vocabulary.

**Reason:** (1) The descending iteration meant a score of 52 reported "Urban Biodiversity Node (gap 39)" instead of "Registered Ecological Garden (gap 9)" — wrong on every profile except Rupert. Snapshots in most garden JSONs and `registry.json` reflect the buggy output and still need regeneration (see pending-work). (2) Victoria Crescent was already in `data/victoria.json` and `registry.json` but absent from the docs. (3) Victoria's typology was not in the curated vocabulary list — adding it per the rule that new typologies require a decision-log entry.

**Files affected:**
- `/js/reg-score.js` (nextLevel fix — reversed levels array order, removed redundant min:0 entry)
- `/docs/current-state.md` (12 gardens, updated Whitehorse count, council distribution, cluster, typology and role distributions)
- `/docs/data-schema.md` (Heathy Edge Habitat Garden added to typology vocabulary)
- `/docs/decisions-log.md` (this entry)

**Notes:** `rating.next` snapshots on all garden JSONs except Rupert and Victoria Crescent still reflect the old buggy output. Fix: run `nextLevelFromScore` against each garden's score and update `rating.next` / `rating.points_to_next` in both the garden JSON and `registry.json`. Logged in `/docs/pending-work.md`. The `estimateBaseline` → `scoreEcologicalRegistry` infinite recursion is also logged in pending-work — pre-existing, not introduced here.

---

## 2026-05-19 — Integrate SUPER_MIND.md and AI_CONTEXT.md as senior documents

**Decision:** SUPER_MIND.md and AI_CONTEXT.md sit at the repo root as senior documents above AGENTS.md. They are universal across all G&S repos (Registry, Village Rewards, fmeg/fmevc/fmnp, Heirloom, future). AGENTS.md becomes the engineering-specific layer beneath them.

**Reason:** The Registry docs answer how the code, data, and schema work. SUPER_MIND.md answers what the work is for — the four-stage spine (Culture → Discovery → Registry → Incentives), the operating Minds, the tone discipline. Without the senior frame, an engineering agent can build the right schema and the wrong product. With it, every change passes through both gates: does this work mechanically (AGENTS.md + docs), and does it serve the system (SUPER_MIND.md + AI_CONTEXT.md).

**Read order established:**

1. `/SUPER_MIND.md` — strategic frame, every session
2. `/AI_CONTEXT.md` — quick-start tone and rules
3. `/AGENTS.md` — repo-specific engineering brief
4. `/docs/[relevant].md` — subsystem detail

**Five practical-rule questions added to AGENTS.md** as the operational gate before any change:

1. Does this strengthen the whole system?
2. Does this still feel true to Gardener & Son?
3. Is it beautiful, useful, ecological, and legible?
4. Is the public language grounded?
5. Are the gardens, objects, registry, discovery, and incentives still connected?

If any answer is no, the agent surfaces the conflict before proceeding.

**Files affected:**
- `/AGENTS.md` (updated — senior-doc references, practical-rule questions, before-editing flow updated)
- `/docs/registry-product-brief.md` (rewritten lean — defers to SUPER_MIND for strategy, retains engineering specifics)
- `/docs/decisions-log.md` (this entry)

**Notes:** SUPER_MIND.md and AI_CONTEXT.md themselves are not in this repo's /docs/ — they belong at the repo root and are shared across all G&S repos. Tyson's draft of these documents is the source. If they ever need to be updated, the update happens at the source and propagates to all G&S repos.

---



**Decision:** Garden JSON schema, registry strategy, current state, and known-bugs registry have been re-synced against the actual `registry.json` and `york.json` files. Three substantial findings, plus several smaller corrections.

**Findings:**

1. **Strategy A is in use.** `registry.json` carries snapshotted scores, ratings, and badges. The list page reads these without running the engines. Garden JSONs ALSO carry computed snapshots (`rating`, `upgrade_potential`, `points_available`, `yield`). The profile renderer ignores these and recomputes from inputs; the list page uses the snapshot. **Implication: a build script (or careful manual recalc) is required after every garden change.** Today this is manual; making it automatic is the highest-leverage infrastructure investment.

2. **`reg-score.js` `nextLevel()` has a real bug.** It returns the maximum tier above the score, not the immediate next tier. For score 52, it returns Urban Biodiversity Node (91, gap 39) instead of Registered Ecological Garden (61, gap 9). Most garden JSONs and `registry.json` entries reflect the buggy output. Rupert's entry is correctly patched, evidence of an earlier inconsistent fix. **Fix the engine, regenerate all `rating.next` and `rating.points_to_next` snapshots.**

3. **Yield data exists, yield UI doesn't.** Every garden JSON carries a full `yield` block. No profile template renders it. The doctrine in `/docs/revenue-and-yield-rules.md` has been updated to reflect this: data is ready, surface is held pending a deliberate decision.

**Smaller corrections:**

- York Street score: 52, not 37 (was a fabricated number in earlier docs).
- Nicholson is in Stonnington, not Boroondara.
- Council distribution verified: Boroondara 6, Whitehorse 3, Stonnington 1, Darebin 1.
- `typology`, `registry_role`, `trajectory`, `yield` ALL exist in the real garden JSON — they were not "missing fields" as the previous reconciliation claimed. They are simply not rendered by the profile template.
- `garden_type` and `typology` coexist as distinct fields. `garden_type` (free-text descriptor) renders on profile hero. `typology` (curated strategic vocabulary) renders on list page.
- `type` is a legacy field still present on some `registry.json` entries (Mont Albert, Parring Road, Rupert, Windella, York Street). Migrate to `typology`.
- Mont Albert's `rating` is a string ("Design Proposal"), not an object — schema inconsistency.
- `registry.json` `network` block is stale: `network.total_gardens: 7` (actual 11), `network.avg_score: 50` (`statistics.average_score` says 46), `network.total_badges: 30` (`statistics.total_badges_awarded` says 42), `network.total_species: 143` (project memory says 166). Two stats blocks should not coexist.
- Cluster shape is duplicated and inconsistent: flat fields (`connectivity.cluster_name`, `connectivity.cluster_area_ha`) AND a nested `connectivity.cluster` object can disagree. In York's data they do (`cluster_area_ha: 0` vs `cluster.area_ha: 0.074`). The scoring engine reads the flat one.
- York's garden JSON is missing `connectivity.lat` and `connectivity.lng`. The Leaflet map will show the "No coordinates in data" fallback.
- Additional fields discovered and documented: `species_proposed`, `mulch_type`, `assessor`, `verification_label` (stored on garden JSON), `category` (on activity log entries), `soil_health_max`, `water_function_max`.
- Typology vocabulary in use: Urban Ecological Retrofit, Ecological Forest Garden, Ecological Cottage Garden, Connected Habitat Landscape, Wild Native Meadow, Multi-Zone Ecological Garden.
- Registry role values in use: Performer, Connector, Cluster Seed, Prototype.

**Files affected:**
- `/docs/data-schema.md` (full rewrite — registry.json strategy, snapshot fields, known issues catalogue)
- `/docs/current-state.md` (full rewrite — verified gardens table, correct council distribution, typology and role distributions)
- `/docs/scoring-methodology.md` (`nextLevel` bug documented)
- `/docs/revenue-and-yield-rules.md` (yield section status corrected: data exists, UI held)
- `/docs/decisions-log.md` (this entry)

**Open follow-ups, in priority order:**
1. Fix `reg-score.js` `nextLevel()` — reverse iteration order, regenerate every `rating.next` snapshot. One commit.
2. Build (or write a one-shot script for) the registry recalc pipeline: garden JSON → engines → garden snapshot → registry.json. Without this, every manual update will drift.
3. Delete or regenerate the stale `network` block in `registry.json`. Pick one stats source.
4. Migrate `type` → `typology` across all `registry.json` entries. Decide which is canonical and remove the other.
5. Normalise Mont Albert's `rating` field to the object shape.
6. Decide cluster scoping rule (LGA-wide vs suburb) and migrate.
7. Resolve the flat vs nested cluster field duplication in `connectivity`.
8. Add `lat`/`lng` to garden JSONs that lack them (York at minimum).
9. Verify species count against `species.json` metadata.
10. Implement the yield section on profile pages (deliberate decision, decision-log entry required).
11. Resolve `site_visit` vs `site_visit_badge` badge ID inconsistency.
12. Remove the dead `#badgeNotification` system from the profile template.
13. `amphibian_active` badge: rename or add species-type filter.

That's a lot. Most are small, but #2 (the build pipeline) and #1 (the `nextLevel` fix) should come first. Without #2, every other fix risks introducing more drift.

---

## 2026-05-19 — Reconcile docs to York Street profile renderer

**Decision:** The garden JSON schema, design system tokens, profile section structure, and yield section status in `/docs/` have been re-synced to match the actual York Street profile template.

**Reason:** The schema previously documented (`score_breakdown`, `score`, `rating`, top-level `cluster`, `primary_evc` string, `yield` object, etc.) does not match what the renderer actually reads. Garden JSONs store inputs only; scores, badges, ratings, recommendations and baseline are all computed at render time. Several palette tokens were missing. The yield section is not present on real profiles.

**Changes:**

1. **Garden JSON shape rewritten.** Real shape is the rich nested structure consumed directly by `reg-score.js` and `badge-engine.js`. No `score_breakdown`, no stored `score`, no stored `rating`. EVC is a nested `evc` object, not a string. Cluster info lives inside `connectivity`, not top-level. Activity log entries carry `{date, title, type, notes, note_url}`, not `{date, event}`. Added `milestones`, `weed_pressure`, `species_list` (under biodiversity), `fauna_sightings` (under habitat with `verified` boolean), full map coordinates (`lat`/`lng`/`park_lat`/`park_lng`), `effective_ecological_area_ha`, and baseline counterparts for every measured field.

2. **Field name rename status documented.** `garden_type` is the live field name. `typology` is referenced in earlier docs but not in the York renderer. Marked as a verification item.

3. **Fields documented in earlier docs but not in real data flagged.** `registry_role`, `trajectory`, top-level `cluster`, `primary_evc`/`bioregion` strings, `yield` block — all noted as absent and held for future decisions.

4. **Palette expanded from 4 to 7 tokens.** Real Tailwind config: `rg`, `rb`, `rs`, `rl`, `rdp`, `rdl`, `signal`. Signal Green is `#7a9e5f` for the Registry (distinct from Village Rewards `#a8c285`).

5. **Canopy is the default mode.** Documented `<html class="dark">` as default state.

6. **Border-radius rule clarified.** `* { border-radius: 0 !important; }` is enforced globally. The only exceptions are Leaflet map markers (circular), which set `border-radius: 50% !important`.

7. **Profile section structure rewritten** to match the seven sections actually rendered: Hero (with embedded score box), Signals, Score Breakdown, Network Position, Species List, Trajectory, Field Record. No separate yield section.

8. **`site_visit` vs `site_visit_badge` bug surfaced.** Standalone `badge-engine.js` uses `site_visit`; inline York profile uses `site_visit_badge`. Recommended rename to `site_visit_badge` everywhere (to distinguish badge ID from verification level value).

9. **Yield section status corrected.** Not yet implemented on profiles. Doctrine kept (every profile *will* carry a yield section); reality recorded (no profile does today).

10. **`registry.json` strategy left open.** Unresolved whether scores in `registry.json` are snapshotted (strategy A, requires build script) or computed live by the list page (strategy B). Flagged as a blocker before the next garden is added.

11. **Dead notification system flagged.** The York template still contains CSS and JS for an older `#badgeNotification` element that is no longer in the body. Slated for removal.

**Files affected:**
- `/docs/data-schema.md` (full rewrite)
- `/docs/design-system.md` (full rewrite)
- `/docs/scoring-methodology.md` (verification badge ID note)
- `/docs/revenue-and-yield-rules.md` (yield section status)
- `/docs/decisions-log.md` (this entry)

**Open follow-ups:**
- Send a real garden JSON to confirm whether `typology`, `registry_role`, `trajectory` exist in the data but are unused, or do not exist at all.
- Send `registry.json` to resolve the snapshot vs live strategy question.
- Decide and implement the `site_visit_badge` rename.
- Decide and implement the yield section (or formally remove it from doctrine).
- Remove the dead `#badgeNotification` system from the profile template.

---

## 2026-05-19 — Reconcile scoring methodology to reg-score.js

**Decision:** Scoring methodology, rating tiers, verification levels, and yield eligibility threshold in `/docs/` have been re-synced to match `reg-score.js` and `badge-engine.js`.

**Reason:** The docs are the read-on-every-session brief for any agent working on the repo. They must match the running code. They didn't.

**Changes:**

1. **Rating tiers** — doc was 5 tiers ("Garden / Habitat / Ecological / Registered / Reference"); code is 6 tiers ("Basic Garden / Habitat Garden / Ecological Garden / Registered Ecological Garden / High Habitat Garden / Urban Biodiversity Node"). Doc updated. "Reference Ecological Garden" appears nowhere in the code and is not in use.
2. **Yield eligibility threshold** — doc said ≥ 40; code uses ≥ 41 (the Ecological Garden tier starts at 41 in `ratingFromScore`). Doc and York Street's gap (37 → 41 = 4 pts, not 3) updated.
3. **Verification levels** — doc listed `self_assessed` and `professional_assessed`; code recognises four values: `gardener_and_son_verified` (+4 pts, `gs_verified` badge), `site_visit` (+3 pts, `site_visit` badge), `photo_verified` (+1 pt), `self_reported` (0 pts). Doc updated.
4. **Point allocations** — previously deferred to code; now mirrored in `/docs/scoring-methodology.md` as a table per pillar.
5. **Badge list** — replaced placeholder six-badge list with the actual fifteen badges defined in `badge-engine.js`.
6. **`amphibian_active` bug surfaced** — fires on any verified fauna, not amphibian-specific. Open issue.

**Files affected:**
- `/docs/scoring-methodology.md`
- `/docs/revenue-and-yield-rules.md`
- `/docs/current-state.md`
- `/docs/decisions-log.md`

**Open follow-ups:**
- Confirm whether the Python implementation referenced in earlier project history still exists, and if so, audit it against `reg-score.js` for parity.
- `amphibian_active` badge fires on any verified fauna, not amphibian-specific. Decide: rename badge, or add species-type filter to the trigger.

---

## 2026-05-19 — Adopt AGENTS.md + /docs/ knowledge system

**Decision:** Replace the single CLAUDE.md operating brief with AGENTS.md as the canonical cross-agent entry point, mirrored by a thin CLAUDE.md, with subsystem detail extracted into `/docs/`.

**Reason:** A single file was carrying agent instructions, product definition, schema, scoring, design, and current state. As the Registry grows this becomes heavy and brittle. Current state needs to drift independently from stable doctrine. Decisions need their own log. Other agents (Cursor, Codex, Aider) follow the AGENTS.md convention.

**Files affected:**
- `/AGENTS.md` (new, canonical)
- `/CLAUDE.md` (new, thin mirror)
- `/docs/registry-product-brief.md`
- `/docs/scoring-methodology.md`
- `/docs/data-schema.md`
- `/docs/design-system.md`
- `/docs/field-notes-method.md`
- `/docs/revenue-and-yield-rules.md`
- `/docs/current-state.md`
- `/docs/pending-work.md`
- `/docs/decisions-log.md` (this file)

**Notes:** Earlier major decisions (scoring rebalance, Canopy/Understory rename, typology field, registry_role/trajectory fields, yield section, demo garden flag) are not retroactively logged. If any are re-litigated, add an entry then.

---

## How to add an entry

1. Append a new section at the top (immediately under "Entry template").
2. Use today's date in ISO format.
3. Keep each entry under ~150 words where possible. Link to docs or commits for detail. Larger reconciliation entries are fine when they span multiple files.
4. Commit the decision log entry in the same commit as the change it documents.

## What deserves an entry

- Schema additions, removals, or renames
- Scoring threshold changes
- Rating tier changes
- Yield formula or eligibility changes
- New badge criteria
- Design system changes (palette, typography, geometry rules)
- Naming changes (e.g. "type" → "typology", "Light/Dark" → "Canopy/Understory")
- Strategic positioning changes (audience framing, revenue sequence)
- Workflow changes (how gardens are added, how field notes are published)

## What does not need an entry

- Routine garden additions (the act of registering a garden is captured in the garden JSON and `registry.json` — not a decision)
- Routine field note publications
- Content edits to copy
- Bug fixes that preserve behaviour
- Minor visual tweaks within the existing design system

When in doubt, log it.


## 2026-10-08 — Publish Spring Field Notes and featured EVC image

**Decision:** Replace the older September web draft at `/letters/2026-09/` with the supplied Spring 2026 letter. Resolve the web greeting to “there”, use the canonical browser URL and a mailto unsubscribe for the public archive. Add the supplied Coast Banksia photograph at the exact image URL used by the email.

**Reason:** Keep the newsletter browser and share links working and prevent the featured photograph from appearing broken. Recipient-specific unsubscribe links remain the responsibility of the mailing pipeline.

**Files affected:** `letters/2026-09/index.html`, `assets/letters/2026-09/evc-coast-banksia.jpg`.


## 2026-10-08 — Prevent Gmail dark-mode brand recolouring

**Decision:** Use `color-scheme: light only` in the email meta tag, with a `:root { color-scheme: light dark; }` CSS override to retain the existing custom dark styles in Apple Mail.

**Reason:** The first phone Gmail test changed Gardener Green to brown. Gmail's current opt-out preserves the authored palette on supported app versions. Actual phone rendering needs a second test. Reference: https://emailmarkup.org/en/blog/2026/gmail-app-dark-mode-update

**Files affected:** `letters/2026-09/index.html`.


## 2026-10-08 — Record Field Notes opt-outs and suppress future sends

**Decision:** Use an explicit prefilled email unsubscribe route to hello@gardenerandson.com, and accept replies saying “Unsubscribe”. State that the reader sends the email to request removal. Record confirmed incoming requests privately in the connected Gmail mailbox under `Field Notes/Opt-outs` and a local suppression ledger. Exclude recorded addresses whenever the recipient list is rebuilt, and refresh suppression immediately before a list send.

**Reason:** Provide a working opt-out path while Apps Script authentication is unavailable, with an inspectable request history and protection against future sends. Email delivery records the request; a scheduled scan processes the suppression log. This is an email request workflow, not an HTTP one-click unsubscribe endpoint.

**Files affected:** `letters/2026-09/index.html`, `letters/2026-09/letter.txt`. Private recipient and opt-out records stay outside this public repository.


## 2026-10-08 — Raise enrolment capacity for Field Notes send

**Decision:** Raise the global enrolment cap from 20 to 500 per hour until midnight at the end of 8 October 2026, Melbourne time. Restore 20 automatically thereafter. Preserve per-email dedup and claims limits. Expose the effective cap and expiry on the existing health check.

**Deployment:** Live enrolment URL moved from version 22 to version 34. Version 34 uses the original version 22 code with only this capacity and health-check change. Preserve the newer project code in the Apps Script editor with the same narrow change; the other deployment stays at version 33.

**Reason:** Avoid locking out genuine enrolments following the authorised newsletter list send without introducing unrelated code changes.

**Files affected:** `scripts/appsscript/Code.gs`.


## 2026-10-10 — Homepage UI refresh within the existing Registry

**Decision:** Redesign homepage presentation through a scoped stylesheet and explicit section classes. Retain the existing text, section order, enrolment links, theme behaviour, registry data and all JavaScript. Preserve Gardener Green / Registry Beige, Abril and IBM Plex, and square geometry.

**Reason:** Improve visual hierarchy and steward entry points while staying faithful to the repository’s Registry experience. Existing ecological scores and threshold badges carry the incentive; no separate game or points system is introduced.

**Files affected:** `index.html`, `assets/css/registry-home.css`.


## 2026-10-10 — Extend the restrained UI refresh through Registry pages

**Decision:** Use one shared, page-scoped stylesheet for 74 existing pages: garden browsing, profiles and field records, assessment, enrolment, badges, score, demand/live, updates and partner/concept pages. Give operational pages clearer typography, spacing, panels and controls; keep documentary pages lightly treated. Retain all copy, links, JavaScript, data, scoring and consent behaviour. Preserve map geometry and canonical square UI.

**Reason:** Carry the approved homepage refinement through the existing experience without changing the product. Align enrolment surfaces with the Registry palette and fix assessment and level-tooltip mobile overflow.

**Files affected:** `assets/css/registry-pages.css`, linked operational HTML pages, `gardens/**/*.html`, `enrol/index.html`.


## 2026-10-10 — Consistent menu labels and viewport-aware sections

**Decision:** Scope homepage brand styling to the direct brand link and unify navigation-label typography. Size desktop content sections to the viewport below the sticky header; adapt spacing and type on shorter screens. Let long records, directories and mobile layouts flow naturally without clipping or forced scroll snapping.

**Reason:** Fix inconsistent menu text and provide a comfortable section-by-section reading rhythm while preserving all content and interactions. Verified homepage sections at 1366 × 768, profile header/section alignment, and mobile overflow.

**Files affected:** `assets/css/registry-home.css`, `assets/css/registry-pages.css`.


## 2026-10-10 — Private address facts and neutral garden routes

**Decision:** Load garden addresses only from the token-gated private-address endpoint into Garden Facts. Require a verified garden-scoped steward session or ADMIN_TOKEN; the legacy er_admin flag is display-only and offers a token-unlock control. No addresses are added to public JSON, HTML or browser storage. Use stable SHA-256-derived neutral public profile slugs. Move field records with profiles and keep noindex legacy redirects preserving claim queries and section anchors. Update registry/profile links and future profile generation; preserve all garden IDs and scoring.

**Reason:** Make addresses available to authorised stewards/admins without publishing them, and remove street names from visible profile URLs without breaking old links.

**Validation:** Auth denial/success and UI non-disclosure tests; canonical-link and document migration checks; promotion self-test.

**Files affected:** Garden profiles/field-note routes, data URL fields, referring pages/docs, private-detail JS, Apps Script endpoint, promotion script.

**Deployment:** Profile-service Apps Script deployment advanced from version 33 to version 35 on 10 October 2026. The edited source was read back and matched the tested repository source exactly (length 68,703 characters; hash 72d2117c). The separate newsletter enrolment deployment remains at version 34. A live unauthenticated private-address request is denied without returning an address.


## 2026-10-10 — Preserve legacy addresses privately and match highlighted scorecards

**Decision:** Preserve three existing public address values in the private Garden Addresses sheet before removing their public JSON fields. The authenticated address endpoint reads private saved addresses and records; public record responses strip address fields. The one-off migration is editor-only and logs counts, never addresses. Match profile and homepage scorecard surfaces to the highlighted Next Level panel in both themes, including track/marker contrast.

**Reason:** Complete address privacy for the current public data and provide the requested consistent panel treatment. Historical public Git copies are not rewritten by this change.

**Validation:** Apps Script migration completed with three addresses preserved; address-gate and public-response tests passed; computed colours match Next Level in both themes.

**Files affected:** Three garden JSON files (address removal only), Apps Script, shared home/profile styles.

**Deployment verification:** The profile-service deployment is now version 36. The editor-only migration completed with three addresses preserved; the live public JSON files and tested public record responses contain no address fields. The newsletter enrolment deployment remains unchanged at version 34.


## 10 Oct 2026 — Functional invited designer pilot

Replace the illustrative dashboard with private per-practice access, exact-input
garden submissions and an admin review queue. Store credential hashes and client
details in private Apps Script sheets, not a public designers JSON. Designer
attribution remains separate from verification. Publication uses an explicit
reviewed repository tool and live confirmation; default records remain provisional.
This makes designer outreach actionable without inventing activity, evidence or
yield payments. Yield data and concept pages remain available, with profile
rendering hidden. Files: designer-dashboard.html, designer-invite.html, index.html,
assets/css/designer-portal.css, js/designer-portal.js, scripts/appsscript/Code.gs,
scripts/promote_designer_submission.py, scripts/sync_registry.py, data/registry.json,
scripts/test_designer_portal.cjs, scripts/test_designer_publication.py and
docs/designer-pilot.md.

Validation: practice-isolation and publication tests passed, including consent,
revocation, idempotency and privacy. All 28 scoring parity fixtures passed.
Local browser submission, lock and 390px mobile layout passed. Profile service
deployed as version 37; unauthorised live read/admin/submit requests were denied.
The required enrolment reconciliation retains the same two pre-existing missing
publication-ID gaps (SUB-1785378850902-TPUDI, SUB-1785920220843-UQVX6).


## 12 Oct 2026 — Developer principles and evidence-led government pathway

At Tyson’s request, add For developers to the homepage and publish a dedicated
development entry describing proposed baseline, retention, delivery, establishment
and handover principles. Use the existing garden method without inventing a new
star system, legal mandate, partner, threshold, ecological gain or permit benefit.
Research NatHERS adoption from primary government/CSIRO sources; distinguish
minimum building regulation from disclosure. Frame a costed independent pilot as
the first government ask, complementing existing garden, canopy and vegetation
controls. Explicitly expand VISION’s earlier record-keeping-only framing for this
developer proposal while retaining binding council privacy/probity commitments.
The enquiry form prepares a user-reviewed email draft locally; no server storage
or automatic transmission. Files: developers.html, js/developers.js,
assets/css/developers.css, index.html, assets/css/registry-home.css, VISION.md,
docs/developer-policy-roadmap.md, docs/developer-government-brief.md and this log.

Validation: desktop and 390px/1024px responsive checks passed with no horizontal
overflow; professional links are visible at the top on mobile. Local enquiry
preparation and stale-draft clearing passed; no email was sent. IDs, anchors,
internal routes and JS syntax passed. No garden data, scoring or backend changed.
The existing submission reconciliation still reports the same two earlier missing
publication-ID gaps; this presentation/policy work does not change those records.


## 12 Oct 2026 — Documentation reconciliation after professional entry launches

Verified the government brief and policy roadmap already tracked in the public
repo are byte-identical to the supplied Markdown deliverables. Add a docs index
and link both briefs from agent/product context. Reconcile five audiences, the
shipped designer pilot, proposed developer pathway, private credential/data
boundaries, theme/scorecard presentation and source-derived current inventory.
Archive the May inventory instead of treating it as current. Qualify broad
regulatory/baseline claims in VISION and retain council commitments unchanged.
Record the existing third-party verification option/engine mismatch as unresolved;
this docs-only task changes no scoring, records, backend or policy mandate.
Files: AGENTS.md, CLAUDE.md, AI_CONTEXT.md, VISION.md, docs/README.md,
registry-product-brief.md, current-state.md and its archive, pending-work.md,
designer-pilot.md, data-schema.md, design-system.md, scoring-methodology.md and this log.


## 12 Oct 2026 — Repair apparently stale live-demand panels

The sheet is current and polls every minute, but council attribution depended on
old address text present in very few recent rows. Use locally evaluated official
Victorian council polygons, with unmatched coverage and boundary-load failures
explicit. Correct source-versus-view counts and studio/test filter labels, validate
Melbourne/ISO timestamps, expose a manual refresh, and escape feed text used in
HTML. Preserve existing source/channel rules, source privacy and unknown locations.
No source rows or garden records are modified. The point grouping is approximate,
not a statutory boundary determination. Files: live.html,
data/live-victorian-lgas.geojson, scripts/test_live_refresh.js,
docs/live-demand-dashboard.md, docs/README.md and this log.


## 13 Oct 2026 — For brands entry and Yield sponsorship proposition

At Tyson’s request, publish a brand sponsorship entry for ecological gardens,
stepping stones and corridors, linked from the homepage on desktop and mobile.
Explain benefits for local ecology and brands through care, evidence, staff
learning, consented stories and continuity. Use the existing paired design system.
Open enquiries without claiming current payouts, invented sponsors/prices or
verified ecological gain. Sponsor acknowledgement stays separate from assessment;
replace the outdated sponsor-policy reference to offsetting infrastructure with
a contribution model pending separately reviewed methodology. Canonical scoring
and garden/yield data are unchanged. The form prepares a reviewed email draft,
with no automatic send, payment or stored submission. Files: brands.html,
js/brands.js, assets/css/brands.css, index.html, assets/css/registry-home.css,
docs/brand-sponsorship.md, revenue-and-yield-rules.md, registry-product-brief.md,
README.md, pending-work.md and this log.


## 14 Oct 2026 — Compact profile sections and simplify navigation

At Tyson’s request, remove the Example link from the homepage header and let
profile sections follow their content instead of filling a desktop viewport.
Use 40px between sections on tablet/desktop and 32px on mobile, retaining
sticky-header anchor clearance and the existing section order. This reduces
empty scrolling between ecological evidence panels. Files: index.html,
assets/css/registry-pages.css and this log.

## 14 Oct 2026 — Designer attribution and studio dogfooding

Prepare the first phase of Tyson's designer-routing brief: public practice
identities, linked profile attribution, public portfolios with approximate maps,
and validated, sync-derived aggregates. Bush Garden is the Sam Cox record Tyson
identified. G&S remains a designer and is explicitly allowed to verify its own
work; this exception does not imply independent verification. Other practices may
not verify their own gardens. Self-enrolment is not a design-practice ID.
Attribution-only sync refuses score drift and leaves all ecological values intact,
avoiding an unrelated coordinate/data migration. Unknown URLs and joining dates
stay null. Private contacts never enter the public directory. Phase 1 files:
data/designers*.json, attribution inputs/index, scripts/designer_registry.py,
scripts/sync_registry.py, scripts/test_designer_registry.py, scripts/test_parity.py,
profile templates, designers/*/index.html, shared attribution/public scripts and CSS,
this log, data-schema.md and pending-work.md.


## 15 Oct 2026 — Public designer portal and email magic links

Extend the existing pilot rather than replacing its private submission/review
workflow. Public practice portfolios read only actual canonical records, with
quarantined provisional cards and verified-only aggregates. Archive the original
illustrative dashboard. Email access reuses the steward one-use 30-minute pattern
with hashed private tokens, locked consumption, tab-local sessions and revocation.
Saved editor source was read back and matched repository source exactly. The
profile-service deployment is version 38 at the same ID and URL; the newsletter
deployment is unchanged. Files: designer-dashboard.html, js/designer-portal.js,
scripts/appsscript/Code.gs, scripts/test_designer_magic.cjs, archived concept,
designer-pilot.md, data-schema.md, pending-work.md and this log.

## 15 Oct 2026 — Upgrade routing with original-designer priority

Implement Tyson's confirmed 14-day response window, consent per request and G&S
fallback. Server-authenticated steward identity and canonical attribution determine
the route. Original designers cannot retrieve contact before accepting; declines,
expired offers and unassigned gardens release to G&S. History records transitions;
manual completion never changes scoring inputs. Fixture tests exercise a one-minute
window without a real request or mail. Scheduled job setup requires fresh Google
authorization; source is saved but deployment remains version 38 pending that step.
Files: scripts/appsscript/Code.gs, scripts/test_upgrade_routing.cjs, js/reg-routing.js,
profile templates, designer-dashboard.html, js/designer-portal.js and routing docs.

## 19 Oct 2026 — Plant Studio replaces Notion for plants and project palettes

Tyson is retiring Notion to stop paying for it. The plant library now comes from
tinyforests/plants (all 1,152 Notion plant pages exported and merged into the
canonical build; 1,299 species). The Registry serves a generated, public-fields-only
copy at data/plant-library.json — the one sanctioned copy outside the plants repo,
written only by `python3 -m canonical.publish --reg`. Projects (client gardens or
beds) and their chosen plants live in Apps Script sheets, not in this public repo,
because project names carry client names. Clients read one project through an
unguessable view token that returns only the client-facing title, intro and plant
list. Record edits made in the studio are logged per field, overlaid immediately on
both pages, and pulled nightly into tinyforests/plants where they take precedence.
Plant Studio does not touch scoring or any garden record; `garden_id` on a project
is a link only. Files: plants/studio.html, plants/view.html, js/plant-library.js,
assets/css/plants.css, data/plant-library.json, scripts/appsscript/Plants.gs,
scripts/appsscript/Code.gs (routing only), scripts/test_plant_studio.cjs,
docs/plant-studio.md. Deployment: Plants.gs must be added to the Apps Script
project and a new version deployed before the studio works live.

## 20 October 2026 — Plant Studio planting areas

Store planted-bed m² per project zone in a separate Plant Areas sheet. Preserve
existing project/line schemas and tokens; accept optional measurements alongside
save_lines and expose them only through the existing authorised project views.
Gardener & Son calculates descriptive plants/m² only when measurements and plant
quantities are complete. Missing quantities remain unknown, not zero.

Files: scripts/appsscript/Plants.gs, scripts/test_plant_studio.cjs,
docs/plant-studio.md. Frontend lives in tinyforests/gardenerandson.

## 20 October 2026 — Private Notion field records

Import journal text into a separate private Sheets store, never public garden JSON
or Git. Admin and backend-verified sessions for the corresponding garden may read;
only that garden's verified steward can publish or revoke publication. Unmatched
projects remain admin-only until an explicit Registry match. Reassigning a note
resets publication to private. Preserve original attachment references for later
media storage; no photos or videos are uploaded in this migration. Source IDs make
retries idempotent; imports never silently overwrite an existing published note.

Files: FieldRecords.gs, Code.gs routing, Plants.gs import metadata,
js/reg-field-records.js, canonical garden profiles, test_field_records.cjs.

## 31 Oct 2026 — Homepage Gateplate scorecard

**Decision:** Replace the homepage's tier ladder and badge panel with the approved Gateplate design: a square dark face, illuminated green score, garden identity, rating, verification status and verification date. Keep the existing highest-score selection and record link. Profiles retain their detailed scorecards. The bright green is a functional display treatment, not a sitewide palette replacement.

**Reason:** Establish the website face of a future connected garden sign. Display the latest recorded score without implying continuous ecological sensing. Preserve a ledger-derived static fallback and distinguish provisional records. Physical hardware remains a future project.

**Files affected:** `index.html`, `assets/css/registry-home.css`, `docs/design-system.md`, `docs/decisions-log.md`.

## 31 Oct 2026 — Signal supersedes Gateplate

**Decision:** At Tyson's direction, switch the homepage to the Signal concept: garden identity above a large illuminated score, rating below, followed by verification and record identity. Carry Signal forward as the design direction for a future physical garden sign, subject to later daylight and night-time legibility testing.

**Reason:** A single vertical reading order gives the score greater prominence and unifies the intended website and garden-sign identity. This supersedes the Gateplate layout above; data selection, scoring and verification behaviour are unchanged.

**Files affected:** `index.html`, `assets/css/registry-home.css`, `docs/design-system.md`, `docs/decisions-log.md`.


## 4 Nov 2026 — Signal pilot enquiry clarity

- **Decision:** Explain the Registry score beside the concept rendering; bring membership, installation needs and prototype status into a Pilot essentials panel; provide a prefilled, user-sent email enquiry with suburb, Registry identity and site conditions. Link unregistered visitors to enrolment.
- **Reason:** The approved page review identified uncertainty about participation. No confirmed cost, duration, ownership, maintenance, service boundary or response schedule exists in the Signal source, so the page identifies these gaps rather than inventing terms. No working-unit photograph or dimensions were supplied; retain and clarify the labelled concept rendering.
- **Audio boundary:** Describe on-device identification and detection-only retention as intended prototype behaviour, with temporary processing distinguished from retained recordings. Hardware privacy behaviour has not been verified by this page change.
- **Presentation:** Preserve the established Signal treatment; apply the repo’s square-edge rule, readable keyboard focus and sticky-header anchor offset.
- **Files:** `sign/index.html`, `docs/decisions-log.md`. Scoring, records and sensor firmware are unchanged.


## 4 Nov 2026 — Dark Signal face on product and homepage

- **Decision:** Use a shared dark face with illuminated green numerals and selected indicators on `/sign/` and the homepage. Give both the same dark post treatment.
- **Reason:** Tyson requested the dark design to support the battery-powered direction. Reduced display power is a design aim, not a measured result; battery runtime and solar charging remain unvalidated. Initial low-voltage testing remains the stated requirement.
- **Data:** Preserve the homepage’s ledger-derived garden identity, score, verification date, provisional treatment and profile link. Do not add illustrative sensor readings to a real garden. Link to the Signal concept and label the homepage rendering accordingly.
- **Files:** `sign/index.html`, `index.html`, `assets/css/signal-face.css`, `assets/css/registry-home.css`, `docs/decisions-log.md`.


## 4 Nov 2026 — Homepage score context and flat presentation

- **Decision:** Add the same score explanation and methodology link as `/sign/` beneath the homepage record. Remove the homepage post, ground shadow and panel shadow; preserve the product-page rendering.
- **Reason:** Requested by Tyson to make the homepage record more informative and visually flat.
- **Files:** `index.html`, `assets/css/registry-home.css`, `assets/css/signal-face.css`, `docs/decisions-log.md`.


## 4 Nov 2026 — Remove homepage sign commentary

- **Decision:** Remove the added score explanation and Signal concept caption beneath the homepage sign at Tyson’s request. Retain the existing garden-record link and the flat, unmounted panel.
- **Files:** `index.html`, `docs/decisions-log.md`.


## 4 Nov 2026 — Profile-style homepage scorecard

- **Decision:** Replace the Signal sign preview with the profile Ecological Function card in a fixed dark Canopy palette, including level track, next level and earned badges. Preserve real ledger identity, score, verification and record link; no post, shadow or explanatory caption.
- **Data:** Generate static fallback from the current non-demo ledger leader. Refresh progression and badges alongside the existing live hero refresh; withhold badges for provisional records. Do not invent site potential where the homepage ledger supplies none.
- **Files:** `index.html`, `assets/css/home-profile-card.css`, `docs/decisions-log.md`.


## 4 Nov 2026 — Homepage scorecard rollovers

- **Decision:** Restore profile-style level labels on hover and keyboard focus. Expose canonical badge descriptions on hover/focus as well.
- **Files:** `index.html`, `assets/css/home-profile-card.css`, `docs/decisions-log.md`.


## 4 Nov 2026 — Signal two-way record concept

- **Decision:** Incorporate the accepted local sign/card concept into `/sign/` as a scoped interactive illustration. Registry identity, assessed score and verification flow to the sign; sign observations flow back to the profile as evidence. Reassessment remains a separate decision.
- **Scope:** Preserve the homepage card and local draft. Illustrative controls send no data and make no hardware or integration claim. Clarify initial power requirements versus exploratory battery/solar operation.
- **Files:** `sign/index.html`, `assets/css/signal-loop.css`, `assets/js/signal-loop.js`, `docs/decisions-log.md`.


## 5 Nov 2026 — Profile / Connected sign switch across profiles

- **Decision:** Add a shared view switch to all 25 canonical profiles. The profile view keeps its existing score, progression, potential and badges; connected-sign view presents that same assessed record with its badge count and a Signal connection area. Remember the view for the browser session. Future profiles inherit the shared assets through the existing copied profile templates.
- **Data boundary:** There is no configured telemetry feed or Signal schema in the current profile source. Show “Signal not connected” and missing readings, never illustrative samples or inferred measurements. Score calculation, badge awards, verification and canonical garden data are unchanged.
- **Files:** Canonical `gardens/g-*/index.html`, `assets/css/reg-profile-view.css`, `js/reg-profile-view.js`, `docs/decisions-log.md`.


## 5 Nov 2026 — Paired score and badge totals

- **Decision:** Apply the approved reference-inspired two-total layout to all profiles and the homepage. Retain existing renderer IDs, score and badge engines, rating, level-track rollovers, next-level output, conditional baseline/site-potential block, verification, public identity and connected-view switch.
- **Counts:** Use the current engine-rendered badge count and denominator (13 ecological badges, verification excluded), not the draft’s illustrative 15. Preserve withheld state and provisional styling. Add canonical badge descriptions on hover/focus.
- **Implementation:** Shared presentation adapter moves existing DOM nodes and observes upstream rendered outputs without changing records or scoring. No device feed exists; the connected view retains its explicit disconnected state.
- **Files:** Canonical profiles, `index.html`, `js/reg-scorecard-layout.js`, `assets/css/reg-scorecard-layout.css`, `docs/decisions-log.md`.


## 5 Nov 2026 — Compact scorecard sizing

- **Decision:** Reduce number size, metric-tile padding, section spacing and badge padding across the shared scorecard. Keep all content, data bindings, rollovers and view controls.
- **Reason:** Tyson requested a shorter card through smaller sizing.
- **Files:** `assets/css/reg-scorecard-layout.css`, stylesheet versions on profiles and homepage, `docs/decisions-log.md`.


## 5 Nov 2026 — Compact profile pages

- **Decision:** Extend the scorecard’s compact rhythm through full garden profiles: smaller display headings, reduced hero/section/panel padding, tighter signal/species/record spacing. Retain body readability, every section, data binding and control, and map geometry.
- **Scope:** Dedicated profile-only CSS on all 25 canonical profiles; no homepage, scoring, records or access-control changes.
- **Files:** Canonical profiles, `assets/css/reg-profile-compact.css`, `docs/decisions-log.md`.


## 5 Nov 2026 — Tight metric tiles and remove duplicate profile footer

- **Decision:** Reduce metric-tile bottom padding and remove inherited hero minimum-height stretching. Omit the duplicate name/verification/Registry-ID footer on profiles. Keep homepage identity context.
- **Date:** The description box already renders the actual `assessment_date` beside the verification label; retain that existing connection rather than add a second date.
- **Files:** Shared scorecard CSS/JS, asset versions on profiles/homepage, `docs/decisions-log.md`.


## 5 Nov 2026 — Smaller profile-view switch

- **Decision:** Reduce switch text, horizontal/vertical padding and gap below it across all profiles. Desktop buttons are 30px high; touch pointers retain a 36px minimum. Keep labels, focus indication, selection and session persistence.
- **Files:** `assets/css/reg-profile-view.css`, canonical profile asset versions, `docs/decisions-log.md`.


## 5 Nov 2026 — Shorten homepage scorecard header

- Remove the repeated garden name and location above the score tiles. Keep the live garden name binding for the existing footer.

- Set both headline numbers on the homepage card in IBM Plex Mono to match their denominators.

- Extend matching IBM Plex Mono score and badge numerals to all garden profiles through the shared scorecard stylesheet.

## 2026-11-06 — Three Neat Things campaign entry

Added a standalone consumer page at `/gardens-that-give-back/` for the newsletter promotion. It uses a lighter illustrated design and an interactive garden-feature explainer to introduce the five pillars. The score and signup calls to action use the existing `/enrol/` flow, keeping the same consent and scoring process.

Files: `gardens-that-give-back/index.html`, `gardens-that-give-back/page.css`, `gardens-that-give-back/garden.svg`.

## 2026-11-06 — Yield on the newsletter landing page

Added a dedicated Yield section after the energy-rating explainer in `gardens-that-give-back/index.html` and styled its divider in `gardens-that-give-back/page.css`. It explains the proposed sponsor-funded reward in plain language, distinguishes verified eligibility from a provisional score, and gives readers an immediate way to begin.

## 7 Nov 2026 — National original-vegetation lookup during self-enrolment

**Decision:** Route signup by the garden address's state, matching Find My Native
Plants: VIC pre-1750 EVC, NSW pre-clearing PCT, QLD pre-clear RE, WA Beard, with
NVIS pre-1750 MVS elsewhere and on state coverage gaps/service failures. Show
source and broad national resolution. Keep interstate classifications out of EVC
fields, retain lookup provenance in additive Submissions column AO, and allow
signup with unknown vegetation when services fail. Invalidate stale address
results and species handoffs. Replace ungrounded generic plant samples with the
national discovery link. Use the submitted state during promotion, never a
hardcoded Victorian identity.

**Reason:** Discovery and Registry should recognise the same Australian places,
without inventing site-level precision, local species or Victorian classifications.
No scoring or existing garden data changes. All five practical-rule questions
are satisfied by connecting national discovery to an honest, legible record.

**Files affected:** `enrol/index.html`, `jurisdiction/enrolment.js`,
`jurisdiction/test/enrolment.mjs`, `scripts/test_enrolment.cjs`,
`scripts/appsscript/Code.gs`,
`scripts/promote_submission.py`, `docs/data-schema.md`,
`docs/self-enrolment-to-registered.md`, `docs/decisions-log.md`.


## 2026-11-10 — Store signup source and flag Three Neat Things plant offer

**Decision:** Store the signup form's existing `?src=` tag (now also accepted as `?ref=`) in a new additive Submissions column AP `enrol_src`. Signups tagged `threeneatthings` (from /gardens-that-give-back/) get a "6 FREE PLANTS (Three Neat Things)" prefix and source line in the notification email, and a paragraph in the steward confirmation saying six indigenous plants are set aside, with collection from 140 Auburn Road arranged by email.

**Reason:** The landing page promises six free plants to Marnie Hawson's newsletter readers who get a score through it; the backend previously dropped `enrol_src`, so nobody could tell who was owed plants.

**Files affected:** `scripts/appsscript/Code.gs` (`PLANT_OFFER_SRC`, `enrolmentSource_`, AP column, both emails — deployed as signup version 46 on 10 Nov 2026), `enrol/index.html` (`ref` alias), `gardens-that-give-back/index.html` (buttons use `?src=`), `scripts/test_enrol_source.cjs` (new).

## 13 Nov 2026 — Deliver self-enrolment scores through email and profile

**Decision:** Remove the live score total and tier from self-baseline, and replace
the immediate post-submission score/gap reveal with a registration confirmation.
Keep the score in the steward email and add a dedicated provisional profile link.
The profile reads the existing public submission record with consent and status
guards, labels the score self-reported, and links to the canonical garden profile
once published. No scoring rules, submission schema or garden data change.

**Reason:** At Tyson’s direction, let stewards finish recording their garden
without an early score discouraging enrolment. The email and profile retain an
honest, accessible starting point. This supports the five practical-rule questions:
a welcoming entry, grounded claims, and continuity from discovery to the record.

**Files affected:** `enrol/index.html`, `provisional.html`,
`js/reg-provisional.js`, `scripts/appsscript/Code.gs`,
`scripts/test_provisional_profile.cjs`, `docs/self-enrolment-to-registered.md`,
`docs/decisions-log.md`. Email delivery requires a signup Apps Script redeployment.


## 16 Nov 2026 — Matched scorecard numerals

- Use Abril Fatface and one sizing rule for the two headline values across the homepage and profiles. Keep denominators and labels unchanged.

## 16 Nov 2026 — Make stewardship consent choices discoverable

**Decision:** Add a “Review consent choices” link with a downward arrow beneath
the Step 03 introduction. It targets the consent choices below, with clearance
for the sticky progress rail and reduced-motion support.

**Reason:** The full-height introduction hides the next section on desktop.
A labelled, keyboard-accessible continuation makes the next action clear while
keeping the Registry’s restrained design and existing consent behaviour.

**Files affected:** `enrol/index.html`, `docs/decisions-log.md`.

## 16 Nov 2026 — Show location lookup activity and bound green-space waits

**Decision:** Give all three enrolment location results indeterminate loading
bars and accessible busy/status states, with static bars for reduced motion.
Keep the existing parallel Overpass mirrors, cap requests at eight seconds,
cancel superseded park requests, and cache up to twenty successful queries in
memory. Remove the delayed automatic retry and reject incomplete server results.
Distinguish service failure from a successful search with no nearby park.

**Reason:** Make background activity visible and prevent slow services from
leaving stewards waiting indefinitely. Cached repeat queries avoid another
network request. Lookups remain optional; search coverage and scoring are unchanged.

**Files affected:** `enrol/index.html`, `scripts/test_enrolment.cjs`,
`scripts/test_location_loading.cjs`, `docs/decisions-log.md`.

## 16 Nov 2026 — Personalised next steps and complete enrolment answers

**Decision:** Step 05 links directly to `https://plantsofplace.com/`, styles the
plant finder as a matching button, and suggests actions for up to three weaker
self-baseline areas. Rank against the answers available within each pillar, not
unavailable verification points; label the advice as derived and self-reported.
No scoring weights, thresholds or garden records change.

Require complete identity, selected address, garden size and explicit baseline
answers before continuing/submitting. Multi-select “none” choices are exclusive;
clearing every choice returns a question to unanswered. Add explicit “none”
choices for planting layers and the optional species checklist. Recheck at the
submission handler rather than relying only on disabled buttons.

**Reason:** A blank answer must not become an invented zero. Useful improvement
advice should follow the steward’s answers without promising points for planned
work or penalising them for verification-only criteria.

**Files affected:** `enrol/index.html`, `scripts/test_enrolment_flow.cjs`,
`docs/decisions-log.md`.

## 16 Nov 2026 — Select an address before showing location results

**Decision:** Automatically search for Australian address suggestions while typing.
Require an explicit suggestion selection before enabling Continue or showing
vegetation, green-space and registered-garden lookups. Remove blur-based geocoding
of unselected text. Edits invalidate the selection and hide old results. Suggestions
are keyboard-accessible buttons; search has loading, no-match and failure messages.
Ecological lookup outages after selection remain non-blocking.

**Reason:** At Tyson’s direction, show location context only for the address the
steward has selected, avoiding silent guesses from incomplete address text.

**Files affected:** `enrol/index.html`, `scripts/test_enrolment.cjs`,
`scripts/test_location_loading.cjs`, `scripts/test_enrolment_flow.cjs`,
`docs/decisions-log.md`, `docs/self-enrolment-to-registered.md`.

**Related domain repair:** GoDaddy confirmed permanent (301) forwarding from
`plantsofplace.com.au` to `https://plantsofplace.com/` on 16 Nov 2026. DNS/SSL
propagation may take up to 48 hours; this is separate from the local page changes.

## 16 Nov 2026 — Plant Diversity Structure in self-baseline

**Decision:** Label the self-baseline plant pillar “Plant Diversity Structure”,
including its corresponding Step 05 recommendation heading.

**Reason:** Tyson’s requested steward-facing wording. The `bio` key, point values,
canonical scoring methodology and garden records are unchanged.

**Files affected:** `enrol/index.html`, `docs/decisions-log.md`.

## 16 Nov 2026 — Plant Diversity Structure across the site

**Decision:** Extend the steward-facing pillar name “Plant Diversity Structure”
through public pages, council decks, field notes, shared scoring/opportunity
display labels, garden snapshot labels and supporting methodology documentation.
Retain machine keys such as `biodiversity` and `biodiversity_structure`.

**Reason:** Tyson requested consistent wording throughout the site. This is a
label change only; point allocations, calculations and recorded measurements
are unchanged. Historical decision entries retain their original wording.

**Files affected:** `yield-demo.html`, `profile.html`, `decks/merri-bek/detail.html`, `slides.html`, `decks/merri-bek/deck.html`, `v2/reg-score-v2.js`, `js/reg-score.js`, `decks/whitehorse/deck-original.html`, `decks/whitehorse/deck.html`, `decks/whitehorse/pilot.html`, `docs/scoring-methodology.md`, `js/reg-opportunities.js`, `decks/yarra-ranges/detail.html`, `decks/yarra-ranges/deck.html`, `docs/developer-government-brief.md`, `decks/yarra-ranges/dashboard.html`, `scripts/promote_designer_submission.py`, `docs/REGISTRY-OPPORTUNITY-MODEL-v2-PROPOSAL.md`, `decks/monash/detail.html`, `decks/monash/deck.html`, `decks/monash/dashboard.html`, `decks/whitehorse-ecological-registry.html`, `developers.html`, `gardens/g-2942b7a03783/field-notes/2026-02-15.html`, `decks/boroondara/deck.html`, `gardens/g-2942b7a03783/field-notes/002.html`, `decks/boroondara/slides.html`, `assess.html`, `boorondara-dashboard.html`, `index.html`, `scripts/reg_opportunities.py`, `gardens/g-62a8b20f8af5/field-notes/002.html`, `scripts/reg_score.py`, `gardens/g-62a8b20f8af5/field-notes/2026-04-01.html`, `data/sirgarnet.json`, `BRAND_BOOK.html`, `data/canterburyg02.json`, `data/auburn_test.json`, `data/welcome.json`, `data/windella.json`, `data/leopold.json`, `data/evelina.json`, `data/gardentrail.json`, `data/parringroad.json`, `data/bushgarden.json`, `data/smokebush.json`, `data/dewrang.json`, `data/nicholson.json`, `data/parring.json`, `data/arundel.json`, `data/middlesex.json`, `docs/decisions-log.md`.

## 16 Nov 2026 — Individual homepage badge explanations

**Decision:** Turn the fourteen badges in “Signals, not stickers” into buttons,
each opening a distinct native dialog with its meaning and current award rule.
Use canonical badge names, including Fauna Active, and the existing theme palette.
Provide close, backdrop and Escape dismissal, focus containment and focus return.

**Reason:** Make each badge understandable without leaving the homepage. Explain
actual engine behaviour: Pollinator Rich currently counts verified fauna sightings
without filtering for pollinators. Preserve that rule and state its limitation;
do not silently change awards or imply independent certification.

**Files affected:** `index.html`, `assets/css/registry-home.css`,
`js/home-badge-dialogs.js`, `docs/decisions-log.md`.


## 2026-11-17 — Keep the Three Neat Things tag when readers take another route

**Decision:** /gardens-that-give-back/ now leaves a 30-day first-party tag (`localStorage.enrol_src_offer`) when it loads. The signup form uses it only when no `?src=` / `?ref=` or session tag is present, and again accepts `?ref=` as an alias of `?src=` (lost in the 16 Nov flow change).

**Reason:** Marnie Hawson's newsletter went out on 17 Nov linking to the landing page. A reader who saw the offer but reached the form via the home page or a later visit was recorded as "(direct)" and would not be flagged for plants.

**Files affected:** `enrol/index.html`, `gardens-that-give-back/index.html` (script tag before `</body>`; keep it if the page is rebuilt from the design canvas). No backend change.

## 18 Nov 2026 — Infrastructure Victoria: linked evidence, opening proposition and dual-screen presentation

**Decision:** Keep the existing Infrastructure Victoria briefing and evidence dashboard, add canonical public-profile links to the three ledger examples (Bush Garden, The Refuge and Modern Apartment), and bookend the 15-slide narrative with the same measurement-infrastructure proposition. Add a presenter mode with private current/next speaker notes and a timer to the existing deck, and create a separate `screen.html` audience presentation using the same slides. `P` toggles presenter mode; `F` opens the synced audience window; `Shift+F` toggles browser full screen. Presenter and audience windows sync slide numbers through a scoped BroadcastChannel with same-origin messaging fallback. Garden and dashboard links open separately, preserving the slide position.

**Reason:** The meeting may or may not have a shared screen. A private laptop presentation should remain complete on its own, while a screen-ready copy gives presenters notes without exposing them to the audience. Direct links allow reviewers to inspect genuine, existing Registry records. The central proposition is framed as an emerging measurement gap, not a claim of state acceptance, independent verification or statutory standing.

**Files affected:** `decks/infrastructure-victoria/deck.html`, `decks/infrastructure-victoria/screen.html`, `docs/decisions-log.md`. No scoring, garden data, methodology, dashboard arithmetic or registry status changed.


## 25 Nov 2026 — First SA and photo-verified submission promotion

Prepared A House Called Hortense, Glandore, submission SUB-1794868103802-8XMTZ,
as the first South Australian garden and first remotely photo-verified promotion.
The guarded scaffold confirmed verified status and record/score consent.
Gardener & Son remotely reviewed steward photographs and the dated pocket-planting
list supplied 24 Nov 2026; evidence level is `photo_verified`, method remote,
review month 2026-11. No fauna record or professional site assessment is claimed.
No photographs are published while permission remains pending.

The 165 planted individuals are retained as history; 58 named taxa are listed
after deduplication and exclusion of the unidentified lily. The list supports
58 distinct indigenous taxa as the current species input,
without substituting the ramp band; survival remains TO CONFIRM. Five structural
layers are supported by the list and photos: trees, shrubs, grasses/lilies,
groundcovers/herbs and climbers. Canopy is estimated at 20 percent from the photos (TO CONFIRM); indigenous
dominance remains false for the mixed whole garden. The photo review records
soil health 3/5, water function 3/5, four habitat nodes, logs, a water dish and brick
refuges; each assessment is logged against filenames in the record. Memorial
Garden is approximately 200 m away (TO CONFIRM from street-level location).
The existing engine produces 50/100 (18 plant diversity, 11 soil/water, 12 habitat,
2 connectivity, 7 evidence), versus provisional self-assessment 48/100. The lower
score reflects evidence gaps, not a claim of ecological deterioration.

A nullable reference_community records the steward's Grey Box Grassland reference
without inventing a Victorian EVC. Names, contact/address details and precise
coordinates stay private; declined-offer correspondence is stored privately.
Profile uses a neutral route, existing engines and no public images.
Provisional pillar points were 14 plant diversity, 13 soil/water, 13 habitat,
2 connectivity and 6 evidence. Attribution regression now exercises every current
record without assuming a fixed garden count or a pre-existing HEAD version.

Files: data/g-df32c68c9cb2.json, data/registry.json, data/garden-locations.json,
gardens/g-df32c68c9cb2/index.html, docs/data-schema.md,
scripts/test_designer_registry.py, scripts/test_hortense_promotion.py, this log.


### 25 Nov 2026 — Remote photo features and qualifying green space

At Tyson's direction, a photo-verified review may score any feature clearly visible
in a steward photograph, with each input's observation logged against its source
filename and remote-review month. Photo estimates remain TO CONFIRM; photo review
does not create a professional site assessment or a fauna record. Seven garden
photos and the planting workbook, received 24 Nov 2026, are logged as privately
held/unpublished; the email signature is excluded. No photographs are committed.

Sports grounds and ovals do not qualify as parks for connectivity. Qualifying
site types are parks, reserves, gardens and bushland. This is a review rule;
the engine's existing distance bands are unchanged. Glandore Oval (~51 m) is
excluded; Memorial Garden (~200 m) is the reviewed candidate, with distance and
site location still TO CONFIRM. Its map pin is pending review: sync skips automatic
nearest-site resolution for `park_lookup_status: manual_review_pending`, avoiding
a pin for an oval being attached to the garden name. No existing garden changed.

See docs/park-connectivity-audit.md for all existing canonical records that rely
on a park, with stored names/distances and unconfirmed type indicators. Existing
records have no authoritative type field; the audit does not assert eligibility.
Files: Hortense JSON/profile/index and earlier promotion files,
scripts/sync_registry.py, docs/park-connectivity-audit.md.


## 25 Nov 2026 — Private Hortense photo evidence field record

Added ER-AU-SA-GLA-CHU-001 to the field-records allowlist and created a private,
asset-free local import bundle outside Git for the November photo review. The
note includes received evidence, per-photo observations and the 50-point result,
with canopy/park distance unconfirmed and no steward name, contact or street.
Actual archive import awaits an updated existing Apps Script deployment; no
public export, publication or media upload occurs. Studio-authored sources use
`source_type: studio` and null source_url rather than a fabricated Notion link.
Existing Notion imports retain their source links and all publication controls.
Files: scripts/appsscript/FieldRecords.gs, scripts/test_field_records.cjs,
docs/private-field-records.md, this log.


### 25 Nov 2026 — Hortense private archive deployed and imported

Read the existing live FieldRecords.gs through the Apps Script editor and applied
only the garden allowlist addition and studio-source handling. Verified the saved
editor content against those two edits. Updated the existing field-records
deployment (ending rRC) to version 49; deployment ID and access settings unchanged.
Imported one asset-free private record through authenticated field_record import.
Readback matched the approved title/body and garden ID exactly, with no Notion
source URL. Signed-out and invalid-session list responses returned zero records.
No actual steward session was available for an end-to-end steward UI test; existing
garden-scoped access tests cover that permission path. No note body, token,
attachment or private bundle was committed or pushed.

field-records deployment v49, 25 Nov 2026: Hortense allowlisted, studio source type

## Verification short path — 25 Nov 2026

After Hortense took ~15 steps to verify, the path is now one assessment file
(`docs/templates/assessment.example.json`) and `promote_submission.py --assessment`.
Decisions recorded in code:
- Sports grounds and ovals (`connectivity.park_type` = `sports_ground` | `oval`) are
  recorded but score no park connectivity, in reg_score.py and js/reg-score.js. No
  existing record sets park_type, so no published score changes.
- Photo verification may score any feature clearly visible in a steward photo; each
  scored input lists the supporting photos in `photo_assessment_notes`.
- The assessment file is the review decision; a `pending` sheet status no longer blocks.
- Field records accept any non-demo garden in published registry.json (cached 10 min);
  FR_GARDENS remains as fallback. Needs one deployment (v50) to take effect.
- Private coords now record the garden's real state (was hard-coded Victoria).
Regression: scripts/test_assessment.py rebuilds Hortense's 50 from the template.


### 29 Nov 2026 — Live studio window screens

Added the supplied five studio display pages for lookups, Registry gardens,
Boroondara, seasonal flowering and public garden notes. Figures are read at load
from the public ledger, plant library, updates feed and existing restricted
lookup sheet. Demo and test-named gardens are excluded; provisional and
self-reported gardens remain labelled and outside score aggregates. Garden
pins use public display coordinates only; lookup address text is not rendered.
The screens keep the supplied studio display design and duration pacing.
This connects public studio storytelling to the current ecological record.
Files: studio/screen.css, studio/screen.js, studio/lookups.html,
studio/registry.html, studio/boroondara.html, studio/flowering.html,
studio/signals.html.

## 2026-11-29 — Demo gardens excluded from adjacency; Auburn Road Test Garden registered

- **Decision:** `sync_registry.py` no longer adds gardens flagged `demo: true` to the adjacency index, so a demo record can never be another garden's verified neighbour or earn it connectivity points. The Aug 2026 pipeline dummy `ER-AU-VIC-HW-AUB-0001` ("The Auburn Test") is now `demo: true`, and the real studio test garden is registered as `ER-AU-VIC-HW-AUB-0002`.
- **Reason:** the dummy sits on the same coordinates as the real garden and was giving it +3 connectivity as a verified adjacent registered garden. Its steward, sightings and inputs were placeholder values, so it should not count in public figures either.
- **Files:** `scripts/sync_registry.py`, `data/auburn_test.json`, `data/auburnroad.json`, `data/registry.json`, `gardens/g-b9ed0a3433cc/index.html`, `assets/signs/auburn-road.*`.

## 2026-11-29 — Measured, not installed; Fauna Record badge fix; self-verification disclosed; How it works page

- **Decision:** from 29 Nov 2026, soil health, water function, canopy cover and fauna sightings are recorded from field checks on the day (five one-point checks each for soil and water), never from what was imported, built or planted. Unidentified sightings are `verified: false`. New installs carry an `establishment` block (planting quantities, survival, layer cover, self-sown indigenous seedlings, checks over time), displayed by `js/reg-establishment.js` and not used by the v1 score. The Fauna Record badge now requires `evidence.has_fauna_record`. Gardens G&S designed or enrolled and verified itself, with no independent verifier, show a self-verified notice. A public `/how-it-works.html` explains all of this, including what the score cannot see.
- **Reason:** recorded the old way, a new install reached most of its score on planting day, so establishment could never show; the badge engine awarded Fauna Record from a single sighting; self-verification was true but undisclosed. The v1 method and existing stewards' scores are unchanged (standing no-rewrite rule); abundance and establishment feed v2 after calibration.
- **Files:** `docs/establishment-and-measurement.md`, `js/reg-establishment.js`, all 27 garden profiles + template, `js/badge-engine.js`, `scripts/sync_registry.py`, `yield-demo.html`, `how-it-works.html`, `index.html`, `AGENTS.md`, `data/auburnroad.json`, `assets/signs/auburn-road.*`.

## 2026-11-29 — Enrolment and verification follow the field-check rules; newly planted gardens recognised

- **Decision:** the self-enrolment form asks soil and water as counts of the five published field checks, asks canopy that shades today, and requires a planting stage (newly planted / established / both, optional month). `promote_submission.py` maps field-check-era answers from 2026-11-29, takes soil and water in assessment files only from `field_checks`, builds the `establishment` block from a `planting` section, never verifies `identified: false` sightings, and sets `trajectory: "Newly Planted"`. Profiles show a *Newly planted · baseline score* tag for 12 months from `planted_date`. The self-verified notice now also covers records whose `verifier` is "Gardener & Son".
- **Reason:** the measurement rules only hold if every way a garden enters the Registry follows them, and a new garden should be recognised as a baseline rather than judged against established ones.
- **Pending:** the Apps Script enrolment deployment needs the additive AQ/AR columns (code in `scripts/appsscript/Code.gs` and the doc); until deployed, the stage is captured at verification.
- **Files:** `enrol/index.html`, `scripts/promote_submission.py`, `scripts/test_assessment.py`, `scripts/test_enrolment_flow.cjs`, `scripts/appsscript/Code.gs`, `docs/templates/assessment.newly-planted.example.json`, `docs/establishment-and-measurement.md`, `js/reg-establishment.js`, `how-it-works.html`, `data/auburnroad.json`, `assets/signs/auburn-road.*`.

## 2026-11-29 — Apps Script deployments: planting stage live; steward-session bug fixed

**Enrolment deployment (ID ending …HR_):** now **version 52**, "Signup v48 plus planting stage (AQ/AR)". Built from version 48's own Code.gs and FieldRecords.gs (the lean signup lineage) plus only the planting-stage lines: `planting_stage` / `planted_month` validated, headers AQ/AR added if missing, and the two values written by position after `appendRow`. Tested live with one submission (`SUB-1795911003253-NHYXM`, marked `review_status: test` in the sheet): AQ = `newly_planted`, AR = `2026-11`.

**Failed attempt, rolled back:** version 50 (editor code plus the lines) was deployed to the enrolment deployment at 10:51 and failed its test with `enrolSrc is not defined`; rolled back to version 48 at 10:53. Any enrolment in those ~2 minutes would have returned an error. The cause was in the editor code, not the new lines: see below.

**Pre-existing bug found and fixed — profile-service deployment (ID ending …rRC):** the editor code, captured in version 49 (25 Nov), had the Submissions-column block (`ecological_context` / `enrol_src` headers, `var enrolSrc`, `var plantOffer`) pasted inside `_issueStewardSession` instead of `handleEnrolment`. Every steward magic-link sign-in on version 49 failed with a ReferenceError after the link was marked used, and widened the Steward Sessions tab to 42 columns. One claim was affected (ER-AU-SA-GLA-CHU-001, 28 Nov); that steward needs to request a new link. Fixed by moving the block back into `handleEnrolment`; deployed as **version 51** ("v49 plus steward session fix"). Read endpoints checked before and after (get_garden_record, get_steward_data, invalid verify_claim): identical. Session issuance itself could not be exercised without a real link.

**Editor state:** restored to exactly version 51 (Code.gs 107,515 chars, FieldRecords.gs 5,850) after cutting version 52.

**Open:** the repo `scripts/appsscript/Code.gs` and the editor have drifted both ways (editor has the authorised Registry sender `sendRegistrySignupEmail_`; repo has the provisional-status quarantine in the public record response). Reconcile before the next deployment from the repo. The stray AO/AP header cells in Steward Sessions are harmless and can be cleared.

## 2026-11-29 — Apps Script source reconciled: repo is the source of truth

- **Decision:** merged the live editor and the repo. Taken from the editor: the approved-sender guard (`registrySignupSender_`, `checkRegistrySignupSender`, `sendRegistrySignupEmail_`) and its use for the two enrolment emails, so Registry mail never falls back to the script owner's address. Kept from the repo: the provisional-status quarantine in public record responses, and FieldRecords.gs treating any garden in the published registry as known. Whitespace differences took the repo's form. The editor was then set to the merged files and saved, so repo and editor are identical.
- **Deployed state is unchanged:** profile service stays on version 51, enrolment on version 52. The repo-only changes (quarantine, FieldRecords published-ids) are saved in the editor but **not yet deployed**; they go live with the next profile-service deployment.
- **Rule from here:** change Apps Script in the repo first, paste into the editor, verify the editor matches the repo byte for byte, then deploy. Never edit only in the editor.
- **Files:** `scripts/appsscript/Code.gs`, `docs/pending-work.md`, this log.

## 2026-11-29 — Establishment measurements feed the v2 shadow engine (H-120)

- **Decision:** growth is measured, not asserted. Establishment visits record per-species alive count, height and spread, layer cover and soil checks; a one-off site envelope is recorded at baseline. `v2/from_establishment.js` maps the latest visit into v2 shadow inputs, and `run_shadow.js --establishment` runs it, skipping records with blocking gaps. A synthetic test confirms measured growth raises contribution and closes latent opportunity. The occupied-stratum threshold lives in the locale pack (H-121).
- **Not changed:** the v1 score, any public figure. v2 remains shadow-only until H-101 calibration; no v2 figure is quoted anywhere.
- **Also:** cleared the two stray header cells (AO1/AP1) the steward-session bug wrote to the Steward Sessions tab.
- **Files:** `v2/from_establishment.js`, `v2/test_from_establishment.js`, `v2/run_shadow.js`, `v2/locales/AU-VIC.json`, `v2/HYPOTHESES.md`, `v2/README.md`, `scripts/promote_submission.py`, `docs/templates/assessment.newly-planted.example.json`, `docs/establishment-and-measurement.md`.

## 2026-11-29 — Enrolment deployment v53: renamed tiers accepted again

- **Decision:** deployed the reconciled editor source as **version 53** on the existing enrolment deployment (ID ending …HR_, URL unchanged). Editor Code.gs, FieldRecords.gs and Plants.gs were checked byte for byte against the repo (SHA-256 match) before deploying.
- **Reason:** version 52 (and every enrolment version since the 17 Sep rename) still carried the pre-rename `KNOWN_TIERS`, so the backend silently dropped "Rich Habitat Garden" (61–80) and "Foundation Garden" (0–20) and wrote a blank `provisional_tier`. Affected: `SUB-1794868931765-SHMLA` (Tinaroo Sanctuary, 65), `SUB-1795914653996-X0GWO` (Galada Hill Habitat Garden, 65) and two test rows (`SUB-1794819486262-AK0VJ`, `SUB-1795911003253-NHYXM`).
- **Sheet backfill:** column S set by hand from the stored score: the two 65s to Rich Habitat Garden, the two test rows to Foundation Garden. Older rows keep the pre-rename names they were submitted with.
- **Also now live on the enrolment deployment:** the repo-only changes from the reconcile (provisional-status quarantine in public record responses; FieldRecords treating published gardens as known). The profile-service deployment (…rRC) remains on version 51.
- **Checked:** GET on the /exec URL returns the live status after deploying. No test enrolment was submitted.
- **Files:** this log (Apps Script source unchanged in the repo).

## 2026-11-29 — Steward photos at enrolment, held privately in Drive

- **Decision:** the enrolment form's stewardship step takes up to six optional photographs. The browser resizes each to JPEG (1600 px longest side, quality 0.8) and sends them with the enrolment. Apps Script saves them to `Ecological Registry — Enrolment Photos (private)/<submission ID> — <garden>/` in Drive with default owner-only sharing (claim photos are link-shared; these are not), and writes `photo_count` (AS) and `photo_folder` (AT). Only JPEG/PNG/WebP data URLs up to 4 MB decoded are accepted; extras beyond six are rejected and counted. Photos are saved after the row is written, so a Drive failure never loses an enrolment.
- **Steward email:** the confirmation no longer promises a verification visit. It says gardens are verified from photographs and either thanks the steward for the photos received or asks them to reply with some.
- **Reason:** G&S has no capacity for unpaid verification visits; remote photo verification (Hortense, 25 Nov) is the working path. Drive was chosen over Supabase to avoid a new paid project: the Workspace and Apps Script Drive scope already exist, and claim photos already use the same route.
- **Not changed:** scoring. Photos do not move a self-reported score; they feed the photo verification runbook.
- **Deployed:** enrolment deployment (…HR_) **version 54**, editor verified byte-identical to the repo (SHA-256) first. End-to-end test `SUB-1795946157962-CZ3Y7` (marked `review_status: test`): row written with tier Foundation Garden, AS = 2, AT = private folder; both files owner-only in Drive.
- **Files:** `enrol/index.html`, `scripts/appsscript/Code.gs`, `scripts/test_enrol_source.cjs` (mock fixed for `setValues` and `GmailApp`, photo cases added), `docs/verification-runbook.md`, `docs/pending-work.md`, this log.

## 2026-11-29 — Self-verified notice only on gardens G&S designed

- **Decision:** the profile notice "Self-verified: designed, installed and verified by Gardener & Son" now shows only when `designer_id` is `gardener-and-son` and G&S verified it. Previously it also fired when G&S had only enrolled the garden, so it appeared on Sam Cox's Bush Garden (ER-AU-VIC-NIL-BEL-001) and stated something untrue.
- **Reason:** not every garden on the Registry is designed by G&S. Verifying another designer's garden is not self-verification; the conflict the notice discloses exists only when G&S marks its own design.
- **Files:** `js/reg-establishment.js`, this log.

## 2026-11-29 — Per-profile self-verified notice removed

- **Decision:** removed the "Self-verified: designed, installed and verified by Gardener & Son. Not yet independently verified." notice from every profile (supersedes the notice part of the 29 Nov field-check decision and the earlier entry restricting it to G&S designs). Disclosure now rests on each record's verification label (G&S Verified, Site Visit, Photo Verified, council-verified) and the plain-language explanation on `/how-it-works.html#verification`, reworded to match.
- **Reason:** Tyson's direction. Not every garden is designed by G&S, and the label already says who checked each record.
- **Files:** `js/reg-establishment.js`, `how-it-works.html`, `AGENTS.md`, `docs/establishment-and-measurement.md`, this log.

## 2026-11-30 — Galada Hill registered; iNaturalist sightings; steward garden links

- **Galada Hill Habitat Garden (ER-AU-VIC-BRU-GAL-001)**, Photo Verified, 66 (Rich Habitat Garden). First community planting on public land: Jones Park, Merri-bek City Council, steward-led for about ten years. Rainwater system and swale were mapped from the ramp but not seen in the photos, so set to not seen (69 → 66). EVC 55 copied from the enrolment's own DEECA lookup because the sync could not reach the service. Vision text added to the record.
- **Profile vision text:** The Refuge's "studio garden in Canterbury" paragraph was hard-coded in the profile template and had been copied onto Auburn Road Test Garden and Galada Hill. It now lives in `data/montAlbert.json` as `vision`; the three pages render `R.vision` with a neutral fallback, so new profiles no longer inherit it.
- **iNaturalist import (`scripts/inat_sightings.py`):** pulls animal observations within a radius (default 75 m) of a garden's private position, normally limited to the steward's own iNaturalist login. Research-grade observations become verified sightings (the preferred evidence under the fauna rule); others are kept as awaiting ID and score nothing. One verified record sets `evidence.has_fauna_record`. No coordinates, place names, observer logins or photos are written to the public record; the login and radius sit in `data/private/inat.json`. Radius-only searches need `--all-observers`, because parks and creek trails catch neighbours' records (504 within 250 m of Galada Hill, 16 observers within 75 m). Test: `scripts/test_inat_sightings.py`.
- **Wildlife records on profiles:** `js/reg-establishment.js` now lists identified sightings with links back to iNaturalist (12 most recent) and counts those awaiting ID.
- **Steward garden links:** a signed-in steward can suggest the garden's Instagram handle and their iNaturalist username from the profile. New Apps Script action `suggest_garden_link` checks the steward session, validates the value and writes it to a `Steward Links` sheet as pending, emailing the studio. An approved Instagram handle goes in the record as `links.instagram` and shows as "Follow this garden". The iNaturalist username stays private and feeds the importer.
- **promote_submission.py:** reads the Submissions sheet from a local CSV when `ER_SUBMISSIONS_CSV` is set; self-enrolled gardens get no `designer_id` (the old 'self-enrolled' value failed sync); new profiles are titled with the garden name.

## 2026-11-30 — Steward photographs in the profile hero

- Profiles can show up to four steward photographs in the hero box, under Steward and Registry ID (`renderGardenPhotos` in `js/reg-establishment.js`). A tile opens the photograph larger on the page.
- Visitors stay on the Registry: no "Follow this garden" tag and no outbound Instagram links on any profile (Tyson, 30 Nov). The handle only appears as plain-text credit.
- Shown only when `evidence.public_photo_consent === true`. Photos live in `record.public_photos[]` as `{src, alt, post}`.
- `src` must be a Registry-hosted path (`gardens/…` or `images/…`). Instagram image URLs are never hot-linked: they expire, and the steward supplies or approves the originals.
- Galada Hill: steward's own iNaturalist account (galadahillgardens) imported, 60 sightings within 75 m, 38 research grade. Score 66 → 72. The username stays in `data/private/inat.json`.

## 2026-11-30 — Daily iNaturalist sync (record once, appears on the Registry)

- Chosen over posting to iNaturalist from the Registry, which needs an approved iNaturalist app (owner account ≥2 months old with 10 improving IDs a month) and storing each steward's token. That remains a later option.
- `.github/workflows/inat-sync.yml` runs daily (04:23 Melbourne): `inat_sightings.py --configured` pulls each opted-in steward's observations within their radius, then `sync_registry.py --scores-only --only=<changed>` rescores just those gardens from public files, then commits.
- One secret, `ER_INAT_GARDENS`: only opted-in gardens (steward gave an iNaturalist login), with precise position, radius and login. Set or refresh from the studio Mac: `python3 scripts/inat_sightings.py --print-config | gh secret set ER_INAT_GARDENS -R tinyforests/reg`. Re-run whenever a garden opts in.
- `--scores-only` never touches data/private/, display positions, parks or EVCs, and refuses if any garden outside its scope has drifted (a full sync on the Mac is needed first). The workflow also refuses to commit anything but public data JSON.
- Signed-in stewards see a "Record a sighting on iNaturalist" prompt in their panel. Public visitors see no outbound link.

## 2026-11-30 — Printed sign orders from the steward panel

- Signed-in stewards can order a printed Registry sign from their profile: laminated $15 or foam board $88, up to five, collect from Hawthorn or post (Tyson, 30 Nov).
- `order_sign` in Code.gs requires a valid steward session, takes prices from the server (`SIGN_TYPES`), logs to the Sign Orders sheet, emails NOTIFY_EMAIL and sends the steward a confirmation from the Registry alias. No online payment: G&S confirms and invoices.
- The panel notes that signs on public land need the land manager's permission.

## 2026-11-30 — Opportunity actions only on claimed profiles

- "I've done this", "Get help with this upgrade" and "Invite a neighbour" on Biggest Opportunities now show only to a signed-in steward of that garden, or to admin as a preview (Tyson, 30 Nov). Public visitors see the opportunities without actions.
- In admin preview the forms open but do not send.

## 2026-12-01 — Designer-attested gardens

- A designer or builder can add a garden they made: `/enrol/?designer=<slug>&practice=<name>` (or "Add it as the designer" on the enrolment page). They give their practice, name and email, tick what they did (designed, planted, built), the completion month, and the owner's name and email.
- Designer-attested is **provenance, not verification** (Tyson, 1 Dec). It records who made the garden; it never raises the verification level or the score. The record starts Provisional like any other and is verified from photographs of the garden as it is today.
- **Owner consent comes first.** Designer rows are written with the steward consents (T..W) false and `owner_consent=requested`. The owner is emailed a link to `/consent/`, which calls `owner_consent` on the profile service; yes sets T and U true and `owner_consent=given`, no sets `review_status=owner_declined`. Recorded once per token. The designer never receives the owner's link.
- `promote_submission.py` refuses a designer row until `owner_consent=given`, then writes `designer`, `designer_id` (only if the slug is in `data/designers.json`), `enroller` and a `designer_attestation` block (practice, attested, works_completed, attested_on, owner_confirmed_on).
- Profiles show "Designer-attested · <practice>" as a hero tag beside the verification label, with a tooltip saying what was attested and that verification is separate.
- Submissions sheet columns AU..BD: enroller_role, designer_practice, designer_slug, designer_name, designer_email, designer_attested, works_completed, owner_consent, owner_consent_at, owner_consent_token.
- **Separate designer page (1 Dec, Tyson):** the designer form lives at `/designers/add/` (link: `/designers/add/?designer=<slug>&practice=<name>`) so home gardeners on `/enrol/` never see the designer path. `/enrol/` no longer switches mode or links to it. The page is generated from `enrol/index.html` by `scripts/build_designer_form.py`; run it after any change to the enrolment page (`--check` fails if it is stale).

## 2026-12-01 — Hand-drawn cover and a second (marketing) register

- **Decision:** The homepage opens with the hand-drawn piece *a garden, by itself* (same drawing as gardenerandson.com/garden-by-itself/), then fades from night into the existing hero, which is unchanged. The hand-drawn style becomes the Registry's marketing register; the existing Canopy/Understory system stays as the institutional (serious) register (Tyson, 1 Dec).
- **Why:** Tyson wants a warmer, more human front door for stewards and the public, while keeping the serious register for councils, methods and scores.
- **Rules:** registers never mixed on one surface; the drawing carries no Registry figures; Nanum Pen Script is approved as a fourth family only inside the hand-drawn register. Drawing code is canonical in tinyforests/gardenerandson `assets/hand-drawn/`; this repo carries a copy.
- **Files affected:** `index.html`, `assets/hand-drawn/garden.js`, `assets/hand-drawn/garden.css`, `docs/design-system.md`, `docs/decisions-log.md`.

## 2026-12-01 — Cover at `/`, Registry home at `/home/`

- **Decision:** Separate the hand-drawn cover from the informative homepage (Tyson, 1 Dec). `/` is the cover alone (REG with "Ecological Registry" beneath, "Enter the Registry →" at the top and at the end after "A living garden. A lasting record.", no site navigation). The existing homepage moved, unchanged apart from removing the cover, to `/home/`.
- **Why:** The site navigation told people they were already inside while the drawing asked them to enter; the name was repeated; the floating Enter button sat over the scorecard. Separating them lets the drawing keep its pace and gives the practical homepage its own clear beginning.
- **Links:** every in-Registry `href="/"` (nav wordmarks, back links across pages, garden profiles and field notes, including the profile template `gardens/g-95a9948e6de3/index.html`) now points to `/home/`, so navigation stays inside the Registry. Links to gardens, designers and other pages are unchanged.
- **Files affected:** `index.html` (cover), `home/index.html` (new location of the homepage), every page with a home link, `docs/design-system.md`, `docs/decisions-log.md`.

## 2026-12-06 — Date/EVC snapshots for demand displays

- **Decision:** `live.html` and the studio lookup displays read the published `data/evc-demand.json` snapshot. The exporter requests only timestamp and EVC columns, reads its source identifier from `EVC_LOOKUP_SHEET_ID`, and publishes date/EVC records with per-EVC and per-month counts. It replaces the snapshot atomically after a successful export. Displays remain compatible with existing snapshots and retain the last successful view if a later fetch fails.
- **Reason:** keep public demand displays within a clear data contract. Counts describe recorded lookups across the network, not unique people, gardens or council demand. Publication dates remain visible; snapshot updates are not described as individual live lookups. Geographic lookup detail is unavailable from this contract. The Boroondara garden view continues to use the public Registry ledger.
- **Public-file checks:** add a tracked-file regression guard and a focused CI workflow. The Whitehorse pilot deck uses the Registry contact email.
- **Files affected:** `live.html`, `studio/lookups.html`, `studio/ping.html`, `studio/boroondara.html`, `js/evc-demand.js`, `scripts/refresh_demand.py`, demand regression tests, `scripts/test_no_public_secrets.cjs`, `.github/workflows/public-data.yml`, `decks/whitehorse/pilot.html`, `docs/pending-work.md`, this log.

## 2026-12-09 — Draft a consistent steward communications flow

- **Decision:** Document a proposed manual journey from first profile claim through a small contribution, acknowledgement, reviewed update and seasonal conversation. Use an end-of-spring invitation for December, with one clear next step. Align establishment reminders with the existing 3-, 6- and 12-month evidence cadence. Recipient histories remain private.
- **Reason:** A profile claim needs a continuing relationship, and contributions need a visible response. The existing access flow does not create that follow-up. The November seasonal pilot provides a starting format, but its dates and figures must not be reused as a completed-spring report.
- **Status:** Working proposal. No scheduled communications, preference changes, backend changes or email sends are activated by this documentation. Separate link requests from confirmed claims; check current conversations and suppression before contact.
- **Studio visibility:** Include a private evidence link and received/seen/reviewed/informed states in the proposed workflow. The Galada Hill check exposed a gap between privately held photo evidence and what the profile can display. Private viewing and public photo permission remain separate.
- **Files affected:** `docs/steward-communications.md`, `docs/README.md`, this log.

## 2026-12-09 — Build a private Registry steward inbox

- **Decision:** Add a dedicated `/admin/` inbox, linked from the assessment and designer administration, for each garden's photographs, steward contributions, review handling and next conversation. Aggregate published garden identities and provisional submissions with their existing private evidence sources. Add private workflow, review, contact and photo records to the existing Apps Script spreadsheet.
- **Reason:** The studio could not readily see the Galada Hill photographs or distinguish existing evidence from new steward contributions. A continuing communications flow requires a visible record of what arrived, what has been reviewed and who needs a reply.
- **Boundaries:** Server-checked admin access is required before private reads or writes. Images remain private unless a separate existing publication permission applies. Seen/reviewed/informed are handling states, not ecological verification. Follow-up dates and logged contact do not send mail. Public garden inputs, scores, badges and publication choices are unchanged. Saves use revisions, and contact/photo retries use stable request identifiers.
- **Interface:** Use the existing Canopy/Understory palette and square geometry. Keep the key in the inbox's browser session, clear private content and image memory when locked, and distinguish unavailable sources or unconnected files from an empty record. Retained access sessions are described as retained evidence, not a first-ever claim.
- **Status:** Released on 9 Dec 2026 in PR #69 with Apps Script profile service version 59. Release checks and browser fixture checks passed. Authenticated production overview and Galada detail loaded through existing browser access; anonymous and incorrect-key requests were denied. Galada’s 18 and Hortense’s seven original photographs were connected privately with their original receipt dates and displayed successfully; seven initial follow-up records and seven historical contact records were saved. Follow-up dates are proposed studio reminders, not scheduled sends.
- **Files affected:** `admin/index.html`, `assets/css/steward-admin.css`, `js/steward-admin.js`, `scripts/appsscript/StewardAdmin.gs`, `scripts/appsscript/Code.gs`, `scripts/test_steward_admin.cjs`, `scripts/test_steward_admin_ui.cjs`, `scripts/test_steward_admin_lifecycle.cjs`, `scripts/import_steward_evidence.py`, `scripts/test_import_steward_evidence.py`, `assess.html`, `designer-dashboard.html`, `docs/steward-admin.md`, `docs/README.md`, this log.

## 2026-12-13 — Extend the six-plant offer to Find My EVC registrations

- **Decision:** Recognise `enrol_src=findmyevc` for the existing six free indigenous plants offer. Keep `threeneatthings` eligible so previously promised plants remain attributable. At Tyson's direction, staff and steward emails use the Find My EVC offer name for both eligible tags; direct and unrecognised sources receive no plant-offer message. The original source stays in Submissions column AP and the staff notification's source field.
- **Reason:** Tyson requested the offer for people who visit Find My EVC and register their garden. Campaign attribution must carry through registration so the studio can arrange collection and the steward receives the correct confirmation.
- **Terms:** Six indigenous plants chosen for the garden; one bundle per household; collection from 140 Auburn Road, Hawthorn; while stocks last. Email follow-up arranges the selection and collection. Household and stock checks remain manual. Scoring, verification and garden publication are unchanged.
- **Release:** Requires deployment of the updated Apps Script signup handler before the new campaign links are released. No live deployment or email send is implied by this source change.
- **Checks:** `node scripts/test_enrol_source.cjs` covers both eligible tags and the shared Find My EVC email copy, mixed-case input, stored attribution, and direct/unknown exclusion. Existing photo privacy checks remain in place.
- **Files affected:** `scripts/appsscript/Code.gs`, `scripts/test_enrol_source.cjs`, `docs/self-enrolment-to-registered.md`, this log.

Campaign visits replace older session attribution as well as leaving the 30-day fallback; each storage write is independent. Explicit enrolment src/ref tags still take precedence. The existing campaign page now addresses Find My EVC visitors, replacing the newsletter copy at the same URL. Additional files: `gardens-that-give-back/index.html`, `scripts/test_campaign_offer.cjs`. The actual-script campaign attribution test passes.

- **Backend release:** Signup version 60 is deployed from version 58 plus only the offer delta; profile service remains version 59. The complete editor is restored and byte-verified. No live submission or email was sent.

## 18 Dec 2026 — Auburn Road field photograph

The steward approved the 17 Dec note and its photograph for this profile. Show the full frame with the note, with identification unverified. The activity entry carries its own photo permission so no garden-wide gallery permission is inferred. Keep existing visibility indices and assessment inputs unchanged.

Files affected include `data/auburnroad.json`, `gardens/g-b9ed0a3433cc/index.html` and `gardens/g-b9ed0a3433cc/photos/2026-12-17-wasp.jpg`.

## 18 Dec 2026 — Field records published from Studio

Garden profiles read the reviewed Studio feed separately from the original activity log. This keeps visibility indices stable and lets a reviewer withdraw an entry without editing the scored ledger. Render submitted text literally and keep wildlife identification unverified. Existing handwritten posts stay in the original profile.

Files affected include `js/reg-field-records.js` and `scripts/test_field_feed.cjs`.

## 18 Dec 2026 — Allow successive steward field notes

A pending note should never block the next observation. The Keep field notes form accepts another submission after each receipt. Use the same timestamp when retrying an unchanged request. Require a matching garden session, keep the steward signed in, and keep new field photographs restricted to Drive collaborators for Studio intake. Other opportunities retain their single pending claim rule. Neither submission nor publication changes the score.

Files affected include `js/reg-claims.js`, `js/reg-identity.js`, `scripts/appsscript/Code.gs` and `scripts/test_repeat_field_notes.cjs`.

## 19 Dec 2026 — Keep household positions off public profiles

Public profiles show the suburb and state. Earlier offsets could place a marker close to a home. Remove the household coordinate index, per-garden display coordinates, neighbour bearings and distances, and cached presentation points. Keep the empty index for older clients. Group presentation records by council. Private location data still supports ecological calculations. Authorised stewards can see their own private map. Only administrators can request neighbours’ positions.

Changes apply to garden snapshots and profiles, data/garden-locations.json, scripts/public_location.py, sync, publishing, assessment, Google Apps Script, designer and enrolment pages, Studio displays, Infrastructure Victoria presentations, schema and design guidance, and public data checks. Deploy the Apps Script change separately. Earlier downloads and repository history are outside this change. Rollbacks must preserve the privacy changes.

The Whitehorse and Boroondara council dashboards keep household records in a list. Their maps show public features and modelled scenarios. Boroondara retains the historical snapshot’s derived park proximity bands and counts of gardens within 300 m. They use the original planar distance calculation, sampled park radii and recorded snapshot membership. No household point or bearing is needed in the public page.

## 19 Dec 2026 — Keep park points private

A published park point and the published park distance together place a household on a ring around the park. Where the garden's public name or file names its street, that ring can narrow to a few houses. One live record's published distance was within a metre of the true distance. Public garden snapshots and the public Apps Script record now omit `park_lat` and `park_lng`. The park name and `park_distance_m` remain public, so scores, the Connectivity input and council park bands are unchanged. Sync fills a missing park name or distance but no longer writes the park point publicly. The steward-gated precise map keeps reading the point from the private record. Two free-text notes that quoted park coordinates were edited, and the public location check now rejects coordinate-like numbers in public text.

Files affected include `scripts/public_location.py`, `scripts/sync_registry.py`, `scripts/appsscript/Code.gs`, `scripts/test_public_location.py`, `scripts/test_public_location.cjs`, the 16 garden snapshots that carried a park point, and the data schema. Deploy the Apps Script change separately; until then the public record service still returns park points. Earlier downloads and repository history are outside this change.

## 20 Dec 2026 — Keep enrolment sources private

Remove spreadsheet exports from the website and operator tools. Provisional intake display pauses until a server can return only approved fields. Reject published spreadsheet links in the tracked-file scan. Keep the reviewed field-note form, retire the separate legacy note and positional visibility writes, and require a garden session for species. Omit raw activity from public Google records. Preserve withdrawn slots without their contents to prevent positional drift until stable IDs replace overrides.

Affected files include the directory, provisional script, garden templates, public data and update builder, Apps Script Code.gs, operator scripts, public-data workflow, tests and enrolment runbook.

## 21 Dec 2026 — Email examples in public forms

Use example.com for email placeholders. A real mail domain can make example text look like a person's contact detail. The public file check scans email literals across web files. It permits example.com, example.org, example.net, .invalid, .test and the studio domain for examples, and recognises existing contact links separately. Actual contact links and submitted values are unchanged.

Files affected include the assessment, enrolment, generated designer and plant list forms and `scripts/test_no_public_secrets.cjs`.

## 22 Dec 2026 — Confirm saved registrations during private review

Keep enrolment open while provisional pages are paused. The steward email
includes the self-reported score and explains the review step. Omit the inactive
profile link and publication deadline. When email fails after saving, confirm
receipt on screen and direct the steward to the studio without resubmitting.

Affected files include enrol/index.html, the generated designers/add/index.html,
scripts/appsscript/Code.gs, the enrolment tests and the public data workflow.
