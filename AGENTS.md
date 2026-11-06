<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Mama na Mtoto — agent rules

Offline-first Android app that digitizes Kenya's Mother and Child Health Handbook (MOH 216). Scaffolding and clinical logic live in this repo. Read `docs/DECISIONS.md` before changing data or native permissions.

## Privacy (non-negotiable)

- No backend, no accounts, no analytics, no telemetry.
- No runtime product network calls.
- All caregiver and child data stays on the device.
- Never commit real or realistic child health data, including fixtures. Use clearly labeled SYNTHETIC values in tests.
- Do not enable Android Auto Backup of app data.

## Next.js static export

- `output: "export"` only.
- No API routes, server actions, middleware, or other server-only features.
- Use query-string routes such as `/child?id=...` instead of dynamic server routes.

## Clinical data rules

- Never invent, approximate, or reconstruct WHO L, M, S, or SD-column values. Every number in `src/data/who/` must come from `data-source/who/`.
- Do not convert arm circumference-for-age tables. MUAC is classified by **fixed cutoffs**, not Z-scores.
- Do not store derived vaccine status or scheduled immunization dates. Compute them at read time from administered records plus the KEPI schedule.
- The vaccine schedule is data (`src/data/kepi_schedule.json`), not code.
- Do not add doses, maximum ages, or intervals not stated in the source table without clinical confirmation.
- Clinical thresholds, MUAC cutoffs, growth classifications, and the KEPI schedule **must be reviewed by a clinician before release**. See `docs/KEPI_ENGINE.md` for KEPI-specific review flags.

## Stack (do not substitute without asking)

Next.js App Router (static export), TypeScript strict, Capacitor Android, `@capacitor-community/sqlite`, Local Notifications, Filesystem, Share, `@aparajita/capacitor-biometric-auth`, Recharts, jsPDF, i18next, Vitest, ESLint, Prettier.

## Android reminders

Use inexact local notifications. Do not add exact-alarm permissions.

## Backup rules

- Backups never include secrets (no encryption key, no PIN, no biometric data) or derived data (no reminders table, no computed vaccine statuses or scheduled dates).
- Restore is validate-then-atomic-replace: validate the entire snapshot before touching the database; apply in one transaction; roll back fully on any failure.
- Never log backup contents, passwords, names, dates, or measurements. Logs may contain counts, error types, and format versions only.
- See `docs/BACKUP.md` for the file format, crypto parameters, restore rules, and the manual device checklist.

## App lock rules

- The lock record is stored isolated in private filesystem/secure storage; never in the SQLite database, settings table, or backups. Restore must leave it untouched.
- No app content is rendered (not merely hidden with CSS) while locked.
- Wrap all external-intent flows (backup export, restore file picker, calendar export, notification permissions) in `withLockSuspended`.
- Never log PINs, hashes, salts, or attempts; logs may contain state names and error types only.

## PDF report rules

- Report text goes through the sanitizer (`sanitizePdfText`) for WinAnsi font compatibility.
- Charts are vector drawings using jsPDF primitives; never DOM screenshots or html2canvas.
- The exported filename never contains personal data; always generic (`mama-na-mtoto-report-YYYY-MM-DD.pdf`).

## Development milestones

- Use only the supplied CDC milestone list as feature content.
- Keep milestone wording descriptive and supportive; do not imply a medical conclusion.
- Milestone notes must never appear in PDF reports.

## Docs

- `docs/ARCHITECTURE.md` — system shape
- `docs/BACKUP.md` — backup/restore file format, crypto parameters, and device test checklist
- `docs/DECISIONS.md` — choices and review flags
- `docs/SETUP.md` — Android Studio / JDK / APK
- `docs/GROWTH_ENGINE.md` — WHO growth engine and dev test page specifications
- `docs/APP_LOCK.md` — app lock architecture, crypto parameters, throttling, and verification checklist
- `docs/PDF_REPORT.md` — PDF child health report specification, layout rules, and verification checklist
