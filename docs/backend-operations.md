# Backend operations

The Registry's private backend is one Google Apps Script web app (`scripts/appsscript/`) and the Google Sheet it is bound to. This page covers how it is deployed, backed up and tested.

## Deploying: the repo is the only source

From 5 Dec 2026 the live backend changes only through `.github/workflows/apps-script-deploy.yml`:

- A push to `main` that touches `scripts/appsscript/` runs the backend tests, checks that the live project still matches the repo's previous version, then runs `clasp push` and publishes a new version on the **same deployment ID**. The `/exec` URL never changes.
- If someone edited code in the Apps Script editor, the deploy **stops** instead of overwriting that edit. Copy the live change into the repo, commit it, and deploy again.
- Run the workflow manually in `check` mode at any time to see whether live and repo differ.

Do not paste code into the Apps Script editor any more.

### One-time setup (studio Mac)

```bash
npm install -g @google/clasp@2.4.2
clasp login            # sign in as the Google account that owns the backend script
cd ~/Projects/reg
gh secret set CLASPRC_JSON < ~/.clasprc.json
gh secret set APPS_SCRIPT_ID             # paste the script ID (Apps Script editor > Project Settings)
gh secret set APPS_SCRIPT_DEPLOYMENT_ID  # paste the live web-app deployment ID (Deploy > Manage deployments)
```

Also turn on the Apps Script API for that account at https://script.google.com/home/usersettings.

Then reconcile, once:

```bash
gh workflow run apps-script-deploy.yml -f mode=check
gh run watch
```

If the check shows differences, live and repo have drifted. Bring whatever is right into `scripts/appsscript/`, commit, and push. The deploy then runs from a clean baseline.

## Backups

`Backup.gs` copies the whole backend spreadsheet nightly at 3am (Melbourne time) into the private Drive folder *Ecological Registry -- backend backups* and keeps the latest 30 copies. To install, open the Apps Script editor, run `installBackupTrigger()` once and grant the Drive permission. It takes the first copy straight away.

To restore, open a backup copy and copy the affected tab back into the live sheet. Copies stay in the same Google account. That protects against bad writes and accidental deletion, but not against losing the account itself. An off-account export is a later step.

## Tests

`.github/workflows/tests.yml` runs every `scripts/test_*.py`, `test_*.cjs` and `test_*.js` on each push and pull request. It also checks that every `.gs` file parses. `scripts/test_enrolment_flow.cjs` is excluded until it is repaired (see pending-work).

## Steward endpoint access

Every endpoint that writes or reads a steward's own data requires a valid steward session for that garden, or the admin token:

| Action | Access |
|---|---|
| `add_field_note`, `add_species`, `set_log_visibility` | steward session or admin |
| `get_steward_data` | steward session or admin; public callers get empty lists |
| `save_garden_coords` | admin only |

The steward's email is always taken from the session record, never from the request. Stewards who linked a device before sessions existed (Aug 2026) are asked to sign in again with a fresh email link. Tested by `scripts/test_steward_auth.cjs`.
