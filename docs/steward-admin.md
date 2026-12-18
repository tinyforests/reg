# Registry steward inbox

The inbox at `/admin/` brings private garden evidence, steward contributions and the next conversation into one studio workspace. It is linked from the assessment page and designer administration. It uses the existing Registry admin key and the existing Apps Script service.

**Implementation status, 9 Dec 2026:** The inbox is live at `/admin/` (release #69), with Apps Script profile service version 59 on the existing endpoint. Live anonymous and incorrect-key requests were denied; authenticated overview and Galada detail loaded using existing browser admin access. Backend, interface, lifecycle, evidence-import and public-file checks passed, as did browser fixture checks of photographs, review states, follow-up saves and locking.

Galada’s 18 archived photographs were connected privately with their original 30 Nov 2026 receipt date; all 18 images loaded in the live inbox and the full-size viewer was checked. Hortense’s seven original photographs were recovered from the original email, connected with their 24 Nov 2026 receipt date and all seven displayed successfully. The originals remain in the ignored private archive.

Seven initial manual follow-up records and seven historical contact records were saved from reviewed correspondence. Contact preference remains unknown where it was not confirmed.

## Daily use

1. Open the inbox with the existing admin key. The server verifies access before returning private data.
2. Use **Needs review**, **Not yet seen** or **Follow-up due** to choose a garden. Provisional submissions are identified separately from published records.
3. View its photographs and contributions. Each contribution retains its source and dates, so an imported journal is distinguishable from a steward's new note.
4. Record whether the studio has seen, reviewed and informed the steward about an item. These workflow states do not verify ecological inputs or publish anything.
5. Save the next action, responsible person, who is being waited on and follow-up date. Record the seasonal contact preference and its source; unknown remains unknown.
6. Log an email, call or visit after it actually happens. Logging a contact does not send a message. Answering the steward and updating the ecological record remain separate actions.

The inbox must show source failures as warnings rather than interpreting them as an absence of contributions. A sign-in link request is not a completed claim. Retained session records can establish access; a used link without a completion timestamp must not be presented with an invented claim date.

## Private sources

The backend reads the non-demo garden ledger, the existing Submissions, Steward Emails, Claim Tokens, Steward Sessions, Steward Notes, Steward Species, Steward Links, opportunity Claims and Private Field Records sources. Returned fields are explicitly selected; raw access tokens, session tokens and claim links never form part of the inbox response.

New workflow data lives in private spreadsheet tabs:

| Tab | Purpose |
|---|---|
| Steward Admin Workflow | Per-garden owner, waiting state, next action, due date, preference and notes |
| Steward Admin Reviews | Seen, reviewed and informed timestamps for a specific source item |
| Steward Admin Contacts | Explicitly logged inbound/outbound contacts and their source links |
| Steward Admin Photos | Garden-linked evidence photo metadata and private Drive file references |

These tabs do not change the original submission decision, the public garden JSON, scores, badges or publication choices. Review and workflow saves carry a revision to prevent one browser from silently overwriting another browser's newer changes. Contact and photo uploads use stable request identifiers so a retry does not duplicate a successful write.

## Photographs

Enrolment photos can be read from their existing private Drive submission folder. Additional evidence can be uploaded through the inbox. New uploads remain private; no anyone-with-link permission is added. The authenticated photo operation resolves an asset through its garden before reading bytes, so an arbitrary Drive file ID cannot be used to read unrelated files.

Only JPEG, PNG and WebP photographs are accepted, up to 4 MB each. Images are fetched into the authenticated page, not written to public assets or browser persistent storage. Public photo permission remains separate from private evidence review.

The canonical evidence log can describe files still held only by the studio. A filename or a historical photo review is not proof that the image is already connected to the inbox. Upload those files privately and keep the original received date and source.

### Backfill existing recorded photographs

The backfill tool accepts only images named in the chosen garden's `evidence_log`. It rejects paths outside the supplied directory, validates the media and uses content-derived request identifiers.

```sh
python3 scripts/import_steward_evidence.py \
  --record data/g-df91e92a5147.json \
  --directory data/private/verification --check
```

After the backend is deployed, supply `ER_ADMIN_TOKEN` through the environment and replace `--check` with `--upload`. Do not put the key in command arguments, source code or documentation. The script prints filenames and outcomes, never credentials or image data. Repeating the same import safely skips existing files.

This preserves the original 30 Nov receipt dates for the existing Galada Hill photographs. It does not claim those files were added when the steward subsequently signed in.

## Deployment and verification

`scripts/appsscript/Code.gs` routes `submission_type: steward_admin` to `handleStewardAdmin` in `StewardAdmin.gs`. Read and write operations use POST and require server-validated admin access. No browser display flag grants access.

Pull the live Apps Script into an isolated staging directory first. Compare it with repository source, preserve unrelated live changes, and add the new file and route. Update the existing deployment ID with a new version; do not create a parallel deployment or overwrite divergent live code from this checkout. Publish the static `/admin/` page, stylesheet, script and navigation changes only with a compatible backend, or leave the frontend's explicit unavailable state in place until deployment is completed.

Verify anonymous and incorrect-key requests are denied, authenticated overview/detail work, a photo cannot be read through the wrong garden, workflow changes survive reload and older revisions are rejected. Check lock/logout clears private content, and late responses cannot restore it. Import and read back the existing private photo evidence only after those checks pass.

Relevant checks:

```sh
node scripts/test_steward_admin.cjs
node scripts/test_steward_admin_ui.cjs
node scripts/test_steward_admin_lifecycle.cjs
node --check js/steward-admin.js
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_import_steward_evidence.py
node scripts/test_field_records.cjs
node scripts/test_no_public_secrets.cjs
```

The frontend unit check covers Melbourne dates, queue filters, safe source links and image limits. A browser pass with explicitly synthetic records separately checks sign-in, garden selection, photograph viewing, review saves, follow-up persistence, contact logging and locking. A fixture preview is not evidence that the production backend has been deployed or that existing photographs have been backfilled.

See [Steward communications](steward-communications.md) for the proposed cadence, [Private imported field records](private-field-records.md) for publication boundaries, and [Verification runbook](verification-runbook.md) for the ecological review workflow.

### Repeat field notes

For a release, apply the field-note changes to the current profile deployment only. Preserve the separate signup deployment and the latest editor source, including the intake trigger. Verify session rejection without writing a claim. After deploying the matching profile scripts, send two distinct notes while the first is still pending. Check both entries reach Studio and confirm the corresponding photograph opens. A failed upload must leave the form available for retry. Ordinary one-off claims still reject duplicates.
