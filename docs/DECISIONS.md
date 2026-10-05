# Decisions

Reasonable choices made during project setup. Items marked **FLAG FOR REVIEW** need an explicit product or clinical decision.

## App identity

- **App name:** Mama na Mtoto
- **Application ID:** `ke.mamanamtoto.app` (**FLAG FOR REVIEW** — confirm before any store listing or signed release)
- License: not chosen yet (left for the maintainer)

## Capacitor biometric / PIN plugin

Chose `@aparajita/capacitor-biometric-auth` because it is maintained for Capacitor 8, supports biometric unlock with device PIN/pattern fallback, and can be mocked during web development. Alternatives such as `@capawesome/capacitor-biometrics` were not selected so we stay on one well-documented plugin.

## i18n library

Chose `i18next` + `react-i18next` because they run fully in the client and work with Next.js static export. `next-intl` and next-i18next often rely on middleware or server rendering, which static export cannot use.

## SQLite plugin

Chose `@capacitor-community/sqlite` because it is maintained and supports SQLCipher encryption on device. Browser/dev uses the in-memory repository implementations instead of SQLite.

## WHO table stitching (13-week vs 5-year)

**FLAG FOR REVIEW**

Age-based tables (WFA, HCFA, LHFA) are keyed in **days**.

- Weeks 0–13 (days 0, 7, …, 91) come from the 13-week Excel file (`age_days = week * 7`).
- Months 4–60 come from the 5-year file (or 0–2y / 2–5y files for LHFA). `age_days = round(month * 30.4375)` using WHO's 365.25/12 month length.
- Months 0–3 in the monthly files are **not copied** into JSON, because that range is taken from the weekly files.

See `src/data/who/README.md` for measured disagreements at overlapping keys.

## Age lookup between rows

**FLAG FOR REVIEW**

Converted tables are not daily. After day 91 the next WFA/HCFA/LHFA key is day 122 (month 4). Proposed runtime lookup (not implemented yet):

1. If the child's age in days matches a row key exactly, use that row.
2. Otherwise **linearly interpolate L, M, and S** (and SD columns if needed) between the nearest lower and higher keys.
3. Do not invent values outside the published key range; return “out of range”.

Nearest-row lookup would be simpler but would jump at midpoints. Interpolation matches typical WHO Anthro behaviour more closely. Please confirm before implementing `lookupLms`.

## Weight-for-length vs weight-for-height

WFL (45.0–110.0 cm) and WFH (65.0–120.0 cm) are separate JSON files per sex. They overlap 65.0–110.0 cm and are **not merged**. Proposed later selection rule: recumbent length and age under 24 months use WFL; standing height and age 24 months or older use WFH; apply the 0.7 cm length/height adjustment when measurement mode does not match the age convention.

## MUAC

MUAC classification uses fixed cutoffs for 6–59 months, not arm-circumference-for-age Z-scores. Arm circumference Excel files were not present in `data-source/who/` and must not be converted even if added later.

## INTERNET permission

`android.permission.INTERNET` is **kept**. Capacitor's Android WebView serves the bundled app over a local HTTPS origin. Removing INTERNET is likely to break that WebView. This app still must not make product network calls (no backend, analytics, or telemetry).

## Reminders

Local notifications are inexact. `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` are not declared. Rolling window: 1–60 days ahead (`src/lib/reminders/scheduler.ts`).

## Android backup

`android:allowBackup="false"` plus exclude-all backup and data-extraction rules so handbook data is not copied to Google cloud backup.

## Tests and CI

- Vitest unit tests use clearly labeled **SYNTHETIC** LMS values and fixtures. No real child records.
- Data-integrity tests that open Excel skip when `data-source/who/` is absent (CI).
- Converted JSON is committed so CI does not need the gitignored Excel files.
- `reference_version` for WHO JSON is `2006.1` (source year 2006 plus our conversion packaging). **FLAG FOR REVIEW** if a different version string is preferred.
