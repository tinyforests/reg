# Self-enrolment → Registered: pipeline and runbook

How a public self-enrolment becomes a registered garden, the gap that used to
swallow verified submissions, and the guardrails now in place.

## Public display and private operations, 20 Dec 2026

Never publish the workbook or serve its rows to a browser. Keep local exports outside the checkout. Set ER_SUBMISSIONS_CSV for reconciliation and promotion, and ER_CLAIMS_CSV for claim review. Keep any reports private. Never use a pre-containment rollback build.

The public provisional profile is paused until an approved server response provides only consented display fields. Confirmation emails retain the provisional score. The older release descriptions below are historical.

- **Registered tab** (`registry.html`) reads `data/registry.json` (this repo) and
  skips `status === 'Provisional'`.
- **Provisional tab** shows only provisional entries already approved in the ledger.

A garden is only *registered* once it has an entry in `registry.json` — which
requires a `garden_id`, a `data/<slug>.json`, and a `sync_registry.py` run.

## The gap (what went wrong)

Setting `review_status = verified` in the sheet, on its own, did two things:

1. **Removed the row from the Provisional tab** — `verified` was in
   `PROV_EXCLUDE`.
2. **Did not add it to the Registered tab** — nothing assigns a `garden_id`,
   writes `Records`, or updates `registry.json` automatically.

Result: the row sat verified with an empty `published_garden_id`, invisible on
both lists. The first two self-enrolments (Harry Street; The Refuge) fell into
this gap. Root causes: `verified` was overloaded (it meant both "stop showing as
provisional" and, wrongly, "done"); there was no *verified-but-not-yet-published*
state; and `pull_live_records.py` only refreshes gardens already in the registry,
so it can never discover a new one.

## Guardrails now in place

1. **`scripts/reconcile_submissions.py`** — reads a private Submissions export and
   flags any row that is `verified` with no `published_garden_id`, or published
   but missing from `registry.json`. Exits non-zero on a gap. Run it regularly
   (and before a push).
2. **Review pending records privately.** Check unresolved submissions before registration.
3. **`scripts/promote_submission.py`** — one command turns a verified submission
   into repo artifacts: maps the ramp answers to canonical fields, assigns a
   `garden_id`, writes private coords + `data/<slug>.json` + a `registry.json`
   entry + profile page, and runs `sync_registry.py`. Honors consent, keeps PII
   out of the repo, and (with `ER_ADMIN_TOKEN`) writes `published_garden_id` back
   to the sheet via the new `set_published_id` action in `Code.gs`.

## Runbook: register a verified self-enrolment

> **Superseded (25 Nov 2026):** use `docs/verification-runbook.md` — one assessment file drives photo or site-visit verification end to end. The steps below are kept for history.


1. Do the site visit. In the sheet, use `review_status = verifying` until the
   garden is actually in `registry.json` (so it never disappears mid-flight).
2. `python scripts/promote_submission.py SUB-... --suburb=<suburb> --check`
   — review the derived inputs and garden_id.
3. Drop `--check` to write the files and sync.
4. **Confirm the `TO CONFIRM` figures** in `data/<slug>.json` against the visit
   (the ramp gives point-bands, not exact counts), and set `council`/`ward`.
   Re-run `python scripts/sync_registry.py`.
5. `python scripts/reconcile_submissions.py` — expect no gaps.
6. Commit `data/` + `gardens/<slug>/` and push.

> `Code.gs` change (`set_published_id`) requires a **manual Apps Script
> redeploy** before the automatic write-back works. Until then, set
> `published_garden_id` on the sheet by hand.

## Caveat: ramp answers are points, not figures

The ramp stores each answer as its **points** contribution, so canonical values
(species count, canopy %, layers, habitat features) are reconstructed as
mid-band / best-effort and marked `TO CONFIRM`. Always confirm against the site
visit before treating the score as final.

## National signup vegetation lookup — 7 Nov 2026

`enrol/index.html` calls `jurisdiction/enrolment.js` using the selected Australian
address's state. Routing mirrors Find My Native Plants: Victoria uses containing
NV1750 EVC polygons; NSW uses SVTM 1750 PCT; Queensland uses pre-clear Regional
Ecosystems; WA uses Beard pre-European associations. SA, TAS, NT and ACT use NVIS
pre-1750 MVS. State gaps or outages fall back to NVIS with an explanation. A total
outage leaves the lookup unknown and does not block signup. No nearest-polygon
EVC guess is used. Mapping is context, not measured garden condition.

Only Victorian results populate legacy `evc_code` / `evc_name`. The full result,
source, resolution and lookup provenance are submitted in `ecological_context`.
`Code.gs` whitelists that object into additive column **AO** (`ecological_context`)
without coordinates. Existing A–AN columns keep their positions. **Redeploy the
Apps Script web app with the updated Code.gs before releasing the signup page**;
the old deployment ignores this new field. No test submissions are needed.
The existing promotion/sync process resolves public ecological context separately
from private coordinates; AO preserves the signup result for review rather than
turning a client-supplied classification into a verified public record. Promotion
now uses the recorded state for geocoding, IDs and records; missing states require
review instead of defaulting to Victoria.

Address edits invalidate in-flight lookups, coordinates and previous species
handoffs. Where no local species palette is available, Deepen links to Find My
Native Plants rather than presenting a generic database sample as local species.

Checks: `node jurisdiction/test/enrolment.mjs`,
`node jurisdiction/test/proof.mjs`, and
`python3 scripts/promote_submission.py --self-test`.

`node scripts/test_enrolment.cjs` also checks stale-response rejection, interstate
EVC isolation, reset behaviour and submission sanitisation. Read-only live checks
on 7 Nov 2026 returned classifications for VIC, NSW, QLD, WA and SA (NVIS).
These confirm endpoint responses, not browser CORS or the deployed signup flow;
check those after the Apps Script update and before release.

## Live deployment — 7 Nov 2026

- Editor: https://script.google.com/home/projects/1x8_qE0lGksbmTK_JaJ_UTHEs-WkZDjcg0VPRaRjDHfW9yluvbKWa6l8y/edit
- Signup deployment: `AKfycbywnSUukawAaCJ0JTSo6bowC0TWqGUPtclsvs6bHWglvzp4qtczulyeeFyKHqTt8HR_`, version **45**.
- Version 45 is the previous signup version 34 plus the additive AO storage,
  sanitiser and read-only health flag `signup_context_schema: "1"`. It does not
  roll unrelated newer editor features into this endpoint. Rollback target: 34.
- The editor source was restored to its current multi-file state with the same
  signup addition. The separate Plant Studio deployment remains on version 44.
- Browser lookup checked from the release preview without submitting a garden.

## Live deployment — 10 Nov 2026

- Signup deployment (same ID and URL) moved from version 45 to version **46**.
- Version 46 is version 45 plus the additive AP `enrol_src` column, the
  `threeneatthings` plant-offer flag in the notification email and the extra
  paragraph in the steward confirmation. Nothing else was rolled in. Rollback
  target: 45.
- The editor source was restored to its multi-file state with the same
  addition. Health check returned live after the update.
- Note: the editor's Code.gs differed slightly from the repository copy before
  this change (editor 104,338 characters, repository 104,951); the same patch
  was applied to each. Reconcile separately.


## Score delivery after enrolment — 13 Nov 2026

The signup form does not display a running total or a score reveal after
submission. Its confirmation directs the steward to their email. Score and tier
calculation and the submission fields are unchanged.

The steward email retains the provisional score and adds
`https://ecologicalregistry.org/provisional.html?id=<submission_id>`. This page
reads the same published Submissions CSV as the Registry, requires record/public
score consent, and excludes hidden, rejected and deleted submissions. It displays
only garden name, suburb, submitted date, reference, self-reported score and tier.
Missing records show a publication-delay/withdrawal message; fetch errors offer a
retry. Published records link onwards to their canonical profile from the ledger.
No addresses, contact details, coordinates, badges or verified claims are added.

Release the page and `js/reg-provisional.js` before updating the signup Apps
Script deployment. Apply the email link addition to the deployed signup version;
do not deploy unrelated editor features to this endpoint (see version 45 above).
Released on 13 Nov 2026 via PR #43. Signup is now on version **47**, based on
version 46 with only the profile email link added; rollback target: **46**.
The current editor source was restored with the same link addition, and the
separate Plant Studio deployment remains on version 44. Read-only production
checks confirmed the score-free form, matching profile script and healthy signup
endpoint. No test garden or email was submitted.
Checks: `node scripts/test_provisional_profile.cjs` and
`node scripts/test_enrolment.cjs`. No live submissions or emails are sent by tests.

## Address selection and next steps — 16 Nov 2026

The location step requires the steward to select an autocomplete suggestion.
Typing alone does not trigger ecological lookups or enable Continue. Editing
invalidates the selected address and hides prior results. Address-search failures
must be retried; ecological lookup failures after selection do not block enrolment.
The baseline requires explicit answers, including zero/none choices. Step 05 uses
the existing self-baseline answers for labelled improvement suggestions, without
changing scoring or guaranteeing a score increase. Checks:
`node scripts/test_enrolment_flow.cjs`, `node scripts/test_enrolment.cjs`, and
`node scripts/test_location_loading.cjs`.

## Six-plant offer attribution — 13 Dec 2026

The six-plant offer now recognises `enrol_src=findmyevc` as well as the existing
`threeneatthings` tag. Column AP still records the normalised source without a
schema change. Staff notifications and steward confirmations use the current
Find My EVC offer name for both tags. The staff notification's source field retains
the recorded tag so legacy referrals remain distinguishable internally.
Direct registrations and unrecognised source tags receive no plant-offer message.

The offer is attached to a successful garden self-enrolment, not a verification
result or a minimum ecological score. Fulfilment remains six indigenous plants
chosen for the garden, with collection from 140 Auburn Road, Hawthorn arranged by
email in the next few days. The public terms remain one bundle per household,
collection from Hawthorn and while stocks last. Household and stock checks are
handled by the studio; the campaign tag does not automate fulfilment or reserve
inventory.

Deploy the updated `scripts/appsscript/Code.gs` to the existing signup deployment
(ID ending `…HR_`) before releasing the new campaign links. Verify the saved
editor against repository source before deployment and record the deployed
version. Static-page publication alone cannot activate this backend recognition.

Check with `node scripts/test_enrol_source.cjs`. The mock covers both eligible tags,
Find My EVC notifications and confirmations, normalisation, and exclusion of
direct/unknown sources; it sends no email and creates no live submission.

### Signup release — 13 Dec 2026

The existing signup deployment (ID ending `…HR_`) is now immutable version **60**,
based on deployed version 58 plus only the six-plant offer change. Its URL,
access settings, manifest and other production files are unchanged. Rollback
target: 58. The shared editor was restored with all five existing files and the
canonical offer update, then verified byte for byte; profile service stays on 59.
The release source passed the source, designer, enrolment/privacy and campaign
mocks. No real submission or email was sent during release verification.
