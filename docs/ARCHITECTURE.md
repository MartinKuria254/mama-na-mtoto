# Architecture

Mama na Mtoto is an offline-first Android app that digitizes Kenya's Mother and Child Health Handbook (MOH 216). This document describes the scaffolding architecture. Product screens are not built yet.

## Runtime shape

```
Caregiver device
  └── Capacitor Android shell
        └── Next.js static export (HTML/CSS/JS in `out/`)
              ├── In-memory repositories (`next dev` / tests)
              └── Encrypted SQLite (on device; stubbed)
```

There is no backend, no accounts, no analytics, and no runtime network calls in the product design. Health data stays on the device.

## Web layer

- Next.js App Router with `output: "export"` and unoptimized images.
- Static-export limits: no API routes, no server actions, no middleware, no server-only data loading.
- Child records will be addressed with query strings (for example `/child?id=...`), not dynamic server routes.

## Native layer

- Capacitor Android only (`appId`: `ke.mamanamtoto.app`, pending confirmation).
- Plugins: SQLite (encrypted), Local Notifications, Filesystem, Share, biometric/PIN lock.
- Android Auto Backup is disabled. Notifications use inexact local reminders (`POST_NOTIFICATIONS` on Android 13+). Exact-alarm permission is not declared.

## Data

- SQLite schema: `children`, `visits`, `indicator_results`, `immunizations`, `reminders`, `settings`.
- Immunization **status** and **scheduled dates** are computed at read time and are not stored.
- WHO LMS tables are converted Excel → JSON in `src/data/who/` and bundled with the app.
- MUAC uses fixed centimetre cutoffs, not arm-circumference Z-scores.

## Growth pipeline (future implementation)

1. Lookup LMS (and SD columns) from bundled WHO JSON.
2. Compute the pure LMS Z-score (`src/lib/growth/lms.ts`; implemented).
3. Apply WHO tail adjustment for |Z| > 3 (stub).
4. Classify WAZ/HAZ/WHZ/HCZ (stub). Classify MUAC by cutoffs (stub).
5. Optionally persist `indicator_results` with `reference_version`.

## Internationalization

English and Kiswahili message files live in `src/i18n/`. Translation runs in the browser so static export still works.
