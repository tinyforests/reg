# Steward communications

**Working proposal · 9 Dec 2026.** This is a manual communications plan for discussion and use by the studio. It does not activate a mailing sequence or change contact preferences.

The relationship should continue after registration: welcome the steward, invite a small observation, review it, and show how it contributes to the garden's record. Each message should give something useful and make one next step easy. A reply with a photograph or a few words is enough to begin.

## Communications flow

Timings below are proposed studio targets, not promises already made to stewards. Tyson owns the initial queue; Tyson or Natasha should be named against each reply and review.

| Moment | When | What the steward receives | One invitation | Completion and next step |
|---|---|---|---|---|
| Registration received | At submission | Existing provisional-record confirmation and explanation of photograph review | Send missing evidence, only if it has not already been supplied | Check the submission and email thread; allocate a reviewer |
| First successful profile claim | Next working day | A short personal welcome, profile link and acknowledgement of what they have already contributed | Share one observation, or check one unresolved record detail | Record first confirmed claim separately from later sign-ins; do not repeat a welcome already sent |
| First contribution | About 14 days after welcome, only if still needed | One gentle reminder tied to their garden | Reply with one dated photograph or observation | One reminder maximum; stop nudging after a reply or contribution |
| Contribution received | Within two working days | A personal acknowledgement saying what will be reviewed | Usually none; ask only for essential missing context | Mark review needed and assign its owner and due date |
| Review completed | When the reviewed change is published | What was added, what remains uncertain and the updated profile link | Check that the record reflects their garden | Record the published change separately from the acknowledgement; explain if evidence cannot yet be added |
| Seasonal conversation | Four times a year, adjusted to place and preferences | A short garden-specific note: a useful observation, relevant local context and a question | Describe one change since the last season | Review replies, then send a record-update response |
| Establishment or annual review | New installs at 3, 6 and 12 months, then yearly; established records yearly | Comparison with the dated baseline and the measurements now due | Repeat a photograph from the same point, with the relevant field checks | Combine with the seasonal note when dates coincide; preserve evidence and uncertainty |
| Quiet or paused record | After the one reminder, or immediately on a pause request | No repeated chase; a future seasonal note only where wanted | None | Honour pauses and opt-outs; keep service replies separate from optional seasonal mail |

## Seasonal rhythm

For southern Australian gardens, send a reflection at the end of each season and connect it to the season beginning. Adapt this to the garden's locality; do not apply a Melbourne weather narrative to every address.

| Send window | Looking back | Conversation starter |
|---|---|---|
| Early December | Spring, 1 Sep–30 Nov | What flowered, what visited, or what surprised you? |
| Early March | Summer, 1 Dec–end Feb | What held up through summer, and what needed extra care? |
| Early June | Autumn, 1 Mar–31 May | What changed as the weather cooled: new planting, seedlings or returning visitors? |
| Early September | Winter, 1 Jun–31 Aug | What did you notice about rain, shelter or the first signs of spring? |

These are prompts for observations, not assumptions about what happened. Encourage approximate dates when exact dates are unknown, and retain that uncertainty. A remembered season is not a dated field measurement.

## The December note

**Subject: How was spring at [garden name]?**

Hi [first name],

Now that spring has finished, we'd love to hear what you noticed at [garden name]. What flowered, what visited, or what surprised you?

[One short sentence acknowledging something already recorded or shared.]

A few words and a photograph or two are plenty. If you can, include when they were taken. These small observations help build a record of how the garden changes over time.

Just reply here. We'll review what you send and let you know what we can add to the record.

Tyson & Natasha

Ecological Registry

For established seasonal recipients, include: *Prefer fewer notes? Reply “pause” and we'll pause these seasonal emails.* Where the preference is unknown, establish it in an appropriate personal conversation before adding the steward to recurring seasonal sends.

## Building on the spring pilot

The 4 Nov 2026 pilot notes combined local weather estimates, the garden's record, nearby observations and a product invitation. Keep the connection to place and the garden-specific detail. Focus the next note on one invitation rather than several competing actions.

If a fuller seasonal report is prepared:

- Refresh all inputs. The November notes were part-season reports; they cannot describe the completed 1 Sep–30 Nov season unchanged.
- Put the source, date range and provenance beside each figure. Gridded weather or soil estimates describe an area, not measurements in the garden. Describe comparisons using a named reference period and consistent dates.
- Label nearby observations as nearby, with their observation dates, sources and distance where supported. They do not become garden sightings or proof of wildlife movement.
- Read garden scores, verification labels and profile URLs from current canonical records. Compute any Registry totals from non-demo rows in `data/registry.json`. Do not copy figures from previous mail.
- The current public lookup snapshot supplies dates and EVCs, not geographic detail. Do not recreate the pilot's “within 10 km” lookup counts from that snapshot. See the 6 Dec 2026 decision-log entry.
- Include score changes only when supported by reviewed records. A useful observation need not raise a score. Do not promise points for participation.
- Product updates belong only where relevant and current. Yield remains inactive; a seasonal relationship does not depend on a purchase or a future payment.

## Private working table

Keep one row per garden and steward relationship in a private tracker. Shared contacts can be grouped for sending, but each garden retains its own record. Keep a separate event history so the next send does not overwrite the previous one.

| Field | What to record |
|---|---|
| Garden | Canonical garden ID, name and profile URL; submission ID for a provisional record |
| Steward and contact | Privately held contact, relationship and relevant source thread |
| Record stage | Provisional, reviewed, published; verification label from the record |
| Access stage | Unknown, link requested, first claim confirmed; evidence and date for each known event |
| Contact preference | Seasonal notes wanted, unknown or paused; source/date and any broader opt-out |
| Last contact | Last sent message, last reply and thread link, each with its own date |
| Contribution | Latest evidence received, private evidence link, source (email, profile or import), date received, date seen by studio, reviewer and latest published update |
| Next action | One specific message or studio task, named owner and due date |
| Queue status | Contact check needed, ready to draft, draft ready, sent, awaiting reply, review needed, complete or paused |

Record sends only after successful delivery submission, with message ID, recipient and time. Do not infer delivery, a reply, consent or a completed claim from a drafted message or a link request. Refresh suppression before any send, including the existing private Field Notes opt-outs. No private contact history belongs in public garden JSON or tracked documentation.

For routine outbound invitations, aim for at least 14 days between messages and merge a welcome, seasonal note or due review where possible. Direct answers, access help and acknowledgements can happen sooner. Read the current thread first: an outstanding studio promise takes priority over a new invitation, and agreed delays take priority over the calendar. An unanswered invitation is not permission to keep chasing.

## Current implementation and next build

As inspected on 9 Dec 2026, the repository sends registration confirmations and claim-access links. `handleVerifyClaimToken` marks a token used and issues a session; it does not send a welcome or create a communications task. The `Claims` sheet records opportunity claims, not first profile claims. Field-note submission notifies the studio, but the inspected handler does not acknowledge the steward. Review tooling prepares an email paragraph, not a delivery record.

Start with the manual table and personal replies. A later implementation should add a first-claim event, private communication history, contact preferences and suppression, a review queue and duplicate-send protection before any scheduled sequence. Confirm the live deployment separately before relying on repository behaviour as live behaviour.

### Studio visibility

The studio needs to see what arrived before it can respond. A future private contribution inbox should bring photographs, notes, species suggestions and link suggestions together by garden, with source, received time, unread/reviewed state, assigned reviewer and acknowledgement status. Distinguish a steward's new contribution from a studio import or an automated observation sync.

Photo evidence currently has a visibility gap: private local or Drive files and evidence-log filenames are not a profile gallery. The imported field-record renderer displays text and a retained-photos label, but does not render the attached images. Provide private viewing for the studio and the authorised steward; public publication remains a separate permission. A claimed profile or a photograph supplied for verification does not itself establish public photo permission.

Track **received → seen by studio → reviewed → steward informed**, with publication tracked separately where relevant. This is the operational counterpart of the communications flow, not a promise that submissions automatically become public or change a score.

The existing evidence cadence and measurement rules remain in [Establishment and measurement](establishment-and-measurement.md); observations follow [Field Notes Method](field-notes-method.md). [Council commitments](COUNCIL-PARTNERSHIP-PRINCIPLES.md) continue to govern council-sourced relationships, including commercial separation and consent. [Revenue and Yield](revenue-and-yield-rules.md) governs future-incentive language.
