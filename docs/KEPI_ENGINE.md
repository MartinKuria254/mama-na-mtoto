# Mama na Mtoto — KEPI Immunization Engine Specification & Documentation

The KEPI (Kenya Expanded Programme on Immunization) engine is an offline, pure TypeScript calculation module for Kenya's Mother and Child Health Handbook (MOH 216) digitization. It computes vaccine schedules, derived dose status, reminder schedules, and calendar exports.

---

## 1. Architectural & Privacy Principles

1. **Zero Runtime Network I/O**: The calculation core has no network calls, no telemetry, and no remote dependencies.
2. **Zero Persistence in Core**: The engine accepts typed inputs and returns typed outputs. All state in the developer test harness remains in memory.
3. **Pure TypeScript**: `src/lib/kepi/` has no React, no DOM, and no Capacitor dependencies, allowing 100% execution and testing in pure Node.js/Vitest.
4. **Verbatim Schedule Data**: Never invent, guess, or approximate vaccine ages, intervals, or conditions. All parameters originate from the official MOH Kenya 2023 schedule in `src/data/kepi_schedule.json`.
5. **Traceable Provenance**: Every computed dose returns full provenance metadata including schedule version, rule used for date calculation, and blocking conditions.

---

## 2. Data Source

### 2.1 Source Document
- **Authority**: Ministry of Health, Kenya (MOH 216)
- **Document**: Routine Immunization Schedule in Kenya - 2023
- **Section**: 5.2.1, Table 2
- **Access Date**: 2025-01-07

### 2.2 Transcription Notes
The following transcription anomalies are documented in `src/data/kepi_schedule.json`:
- The MAL_1 row had no contact label in the source (it appears at the top of the second page). It is treated as part of contact 5 (6 months).
- The Vitamin A dosages were partly cut off in the source ("100,00 0IU", "200,00 OIU"). They are read as 100,000 IU and 200,000 IU.
- The note under the table is cut off after "...the vaccine dose is not considered valid and". Do not guess the rest of it.
- Deworming is NOT in this table. Do not add it.
- Vitamin A doses after 18 months are not in this table. Do not add them.

---

## 3. Schedule Data Structure

### 3.1 Dose Definition
Each dose in `src/data/kepi_schedule.json` contains:
- `code`: Stable identifier (never renamed across versions)
- `vaccine_group`: Vaccine group (e.g., "OPV", "Pentavalent", "PCV")
- `name`: Display name in English
- `name_sw`: Display name in Swahili (null = TODO, needs human review)
- `dose_number`: Dose number within the vaccine group
- `contact_number`: Contact visit number (1-12)
- `recommended_age`: {unit: days|weeks|months|years, value}
- `min_age`: Minimum age for administration
- `max_age`: Maximum age for administration (null = no max)
- `min_interval_after`: {dose_code, unit, value} or null
- `sex_applicability`: "male" | "female" | "both"
- `condition`: null | "malaria_area" | "yellow_fever_area" | "outbreak_or_hiv"
- `dosage`: Dosage string
- `route`: Administration route
- `catch_up_allowed`: boolean (true if "first contact after X" in table)
- `source_note`: Original table text

### 3.2 Schedule Version
- Current version: `moh-kenya-2023-1`
- Versioning follows: `{authority}-{country}-{year}-{revision}`

---

## 4. Date & Age Arithmetic

### 4.1 Date-Only Arithmetic
- Dates are ISO date strings ("YYYY-MM-DD")
- All arithmetic uses `Date.UTC` to eliminate timezone and DST errors
- Ages are computed as integer days from date of birth

### 4.2 Calendar Arithmetic Rules
- **addDays**: Add integer days (simple UTC arithmetic)
- **addWeeks**: Add 7 days per week
- **addMonths**: CALENDAR arithmetic with end-of-month clamping (31 Aug + 6 months = 28 or 29 Feb)
- **addYears**: CALENDAR arithmetic with leap year handling (29 Feb + 1 year = 28 Feb in non-leap year)

### 4.3 Age Unit Conversions
- 1 week = 7 days
- 1 month = 30.4375 days (WHO standard: 365.25 / 12)
- 1 year = 365.25 days (WHO standard)

---

## 5. Child-Level Applicability

### 5.1 Child Properties
The `Child` record includes:
- `sex`: "male" | "female"
- `malaria_vaccine_area`: "yes" | "no" | "unknown" (default "unknown")
- `yellow_fever_area`: "yes" | "no" | "unknown" (default "unknown")

### 5.2 Applicability Rules
- **Sex mismatch**: Dose with `sex_applicability: "female"` given to male child = `not_applicable`
- **Area "no"**: Dose with condition requiring area = `not_applicable`
- **Area "unknown"**: Dose with condition requiring area = `conditional` (shown in UI, no reminders)
- **MR_6M_CONDITIONAL**: Always `conditional`, never gets reminders

---

## 6. Schedule Engine

### 6.1 Build Schedule Function
`buildSchedule(child, administeredRecords, today, config)` returns:
- Every dose with:
  - `earliest_valid_date`: Date when dose can be administered (satisfies min age and intervals)
  - `recommended_date`: Date when dose is recommended (DOB + recommended age)
  - `status`: "given" | "due" | "upcoming" | "overdue" | "not_applicable" | "conditional"
  - `blocked_by`: Previous dose code if interval not satisfied
  - `warnings`: Array of warning messages
  - `provenance`: {schedule_version, rule}

### 6.2 Status Determination
- **given**: Administered record exists
- **due**: Today is within the recommended window (recommended_date ± grace days)
- **upcoming**: Recommended date is in the future
- **overdue**: Past the recommended window without administration
- **not_applicable**: Sex or area condition not met
- **conditional**: Area unknown or special condition (no reminders)

### 6.3 Interval Blocking
A dose is blocked if:
- It has a `min_interval_after` dependency
- The previous dose has not been administered
- The administered date of the previous dose does not satisfy the minimum interval

---

## 7. Assumptions Needing Review

The following engineering defaults are implemented and must be reviewed and signed off by a Kenyan pediatrician/clinician before clinical production deployment:

| Parameter | Current Value | Location | Clinical Context & Rationale |
| :--- | :--- | :--- | :--- |
| `OVERDUE_GRACE_DAYS` | `14 days` | `src/lib/kepi/config.ts` | Grace period after recommended age before triggering overdue status. Allows for reasonable clinic scheduling delays. |
| `REMINDER_LEAD_DAYS` | `7 days` | `src/lib/kepi/config.ts` | Days before recommended date to schedule notification. Determines when caregiver sees reminder. |
| `OPV_0_MAX_AGE_DAYS` | `14 days` | `src/lib/kepi/config.ts` | Maximum age for OPV birth dose. Per table: "within the first two weeks of life". |
| `HPV_1_MAX_AGE_YEARS` | `14 years` | `src/lib/kepi/config.ts` | Maximum age for HPV_1 catch-up. Per table: "extend to 14 years for catch-up". |

---

## 8. Clinical Sign-Off Requirement Flags

- **KEPI Schedule**: `src/data/kepi_schedule.json` is transcribed from MOH Kenya 2023. Must be reviewed and signed off by a Kenyan pediatrician before release.
- **Swahili Names**: All `name_sw` fields are null and marked TODO. Need human translation and clinical review.
- **Configuration Constants**: All values in `src/lib/kepi/config.ts` marked "UNREVIEWED ENGINEERING DEFAULT" need clinician review.

---

## 9. Validation & Tests

### 9.1 Unit Tests
Run full suite:
```bash
npm test
```

The test suite covers:
- Schedule data file structure validation
- Dose count matches transcription (28 doses)
- All required dose codes present
- Recommended ages match table
- Minimum intervals match table
- Sex applicability correct
- Condition applicability correct
- Max age constraints correct
- Catch-up allowed flags correct

### 9.2 Date Arithmetic Tests
Tests cover:
- addDays/addWeeks/addMonths/addYears
- End-of-month clamping (31 Aug + 6 months = 28/29 Feb)
- Leap year handling (29 Feb + 1 year = 28 Feb in non-leap year)
- Year boundary cases

---

## 10. Developer Test Page Guide (`/dev/kepi`)

### 10.1 Enabling the Developer Tools
In `.env.local` (or environment):
```bash
NEXT_PUBLIC_ENABLE_DEV_TOOLS=true
```
When enabled:
- A "Vaccine developer tools" button is visible on the home page (`/`).
- The developer tool page is accessible at `/dev/kepi`.
- When set to `false`, `/dev/kepi` renders "Developer tools are disabled" and the home page link is hidden.

### 10.2 Running and Testing on a Mobile Phone

#### A. Over LAN (Wi-Fi Development)
1. Ensure your computer and phone are connected to the same Wi-Fi network.
2. Start the development server binding to all interfaces:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
3. Find your computer's LAN IP address (e.g. `192.168.1.150`).
4. On your mobile browser, open `http://192.168.1.150:3000/dev/kepi`.

#### B. Inside the Android APK (Capacitor)
1. Build the static export and sync native assets:
   ```bash
   npm run build
   npx cap sync android
   ```
2. Open Android Studio:
   ```bash
   npx cap open android
   ```
3. Run the application on an emulator or connected physical Android device (with USB debugging enabled).
4. Tap "Vaccine developer tools" on the home page.

### 10.3 Device Verification Report & Caveats
- **Verified via automated build & simulator tests**:
  - Next.js static export (`output: "export"`) with `trailingSlash: true` loads correctly from Android local WebView assets.
  - Native file export uses `@capacitor/filesystem` (writing to `Directory.Cache`) and triggers the native OS share sheet via `@capacitor/share`. On web browsers, it cleanly falls back to standard Blob downloads.
- **Items needing physical device verification**:
  - OEM-specific file chooser behavior for `<input type="file">` across custom Android ROMs (Transsion HiOS/XOS, Samsung OneUI). (Note: A paste-CSV fallback textarea is provided directly in the UI to prevent any blocker).
