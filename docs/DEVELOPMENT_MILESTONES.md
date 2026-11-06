# Development Milestones

## Content and storage

`src/data/milestones/milestones.json` is version `cdc-2022-1`. Its sole content source is CDC, _Learn the Signs. Act Early._, _Milestone Moments_ (2022 revision). License note: US government public domain; wording paraphrased and adapted. The catalog has 159 items across 2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, and 60 month checkpoints. Stable identifiers use `M{months}_{AREA}_{nn}` and must never be renumbered. Kiswahili drafts are in `milestones.sw.json`; each needs native review.

Parents' answers, optional observation date and note, and lost-skill flags are stored locally in `milestone_observations` and `milestone_checkpoints`. Notes are limited to 280 characters, included in backups, and excluded from PDF reports. Catalog text, current checkpoint, counts, and guidance are derived at read time. Unknown well-formed codes remain in storage for forward compatibility and are ignored by the catalog engine.

## Checkpoint and guidance rules

The current checkpoint is the latest listed month at or below effective age. Children younger than two months see checkpoint two as “coming soon”; the 60-month checkpoint remains current after that age. Earlier checkpoints remain editable. Effective age uses the existing preterm correction and its configured cap, then calendar-month arithmetic.

Guidance is “soon” when a lost-skill flag is set for the current or an earlier checkpoint. Otherwise it is “mention” when the current checkpoint has at least one “Not yet” or “Not sure” answer. Unanswered and future items have no effect. `NOT_YET_MENTION_THRESHOLD = 1` is an **UNREVIEWED ENGINEERING DEFAULT: needs clinician review**. Also review the inherited corrected-age cap, whether guidance should differ by area, and all local wording below.

## Permitted wording adaptations

- `[LOCAL]` M24_MOV_03: stairs with or without help; M30_COG_02: simple problem using a stool or box; M36_MOV_03: spoon or fork; M48_SOC_06: behavior across places including a place of worship.
- `[MAT]` M18_MOV_02: scribbling; M36_COG_01: copying a circle; M48_COG_03: drawing a person; M48_MOV_04: pencil grip; M60_COG_05: writing name letters.

## Assumptions needing review

- Threshold of one current “Not yet” or “Not sure” item.
- Existing preterm correction cap when applied to this feature.
- The four local phrasings and the list of material-dependent items.
- Machine-drafted Kiswahili wording and whether guidance should differ by area.

## Manual device checklist

1. Open a child, open Development, answer Yes, Not yet, and Not sure items, close and reopen the app, and confirm answers persist.
2. Add a date and note to a Yes item, create a PDF report, and confirm the note is absent and counts are right.
3. Mark “lost a skill” and confirm the “soon” message; clear it and confirm it disappears.
4. Back up, uninstall, reinstall, restore, and confirm answers, dates, and notes return.
5. Try a preterm child and confirm the current checkpoint follows corrected age.
6. Read the screen in Kiswahili and note any wording that sounds wrong.
