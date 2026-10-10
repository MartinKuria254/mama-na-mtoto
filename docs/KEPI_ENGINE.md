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
- Contact 3 and 4 intervals are stored as 28 days, derived from the table text "4 weeks after..." for the previous dose of the same vaccine. Flagged as an assumption.
- HPV_2 recommended and minimum age is stored as 126 calendar months, which is 10 years 6 months using calendar month arithmetic.
- name_sw fields are null: TODO — Swahili names need human review.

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
  - `status`: "administered" | "due" | "upcoming" | "overdue" | "not_applicable" | "conditional" | "window_closed"
  - `blocked_by`: Previous dose code if interval not satisfied
  - `warnings`: Array of warning messages
  - `provenance`: {schedule_version, rule}

### 6.2 Dose Date Rule
- `recommended_date` = the later of:
  - Date of birth + the table's recommended age
  - Administered date of the previous dose of the same vaccine + the table's interval (if that previous dose is recorded)
- For contacts 3 and 4, the interval is 28 days after the previous dose of the same vaccine (derived from "4 weeks after...").
- For HPV_2: the later of 10 years 6 months and HPV_1 date + 6 months.
- These "same vaccine" and "later of" readings are assumptions flagged for clinician review.

### 6.3 Status Determination
- **administered**: Administered record exists
- **upcoming**: Today is before recommended_date
- **due**: Today is on or after recommended_date, within overdue grace period
- **overdue**: Past the recommended window without administration
- **window_closed**: Past max_age (only for OPV_0 after 14 days, HPV_1 after 14 years)
- **not_applicable**: Sex or area condition not met
- **conditional**: Area unknown or special condition (no reminders)

### 6.4 Interval Blocking
A dose is blocked if:
- It has a `min_interval_after` dependency
- The previous dose has not been administered
- The administered date of the previous dose does not satisfy the minimum interval

---

## 7. Reminder Planner (Pure Function)

### 7.1 Purpose
The reminder planner (`src/lib/reminders/planner.ts`) is a pure TypeScript function that computes a deterministic list of planned notifications. It has no React, Capacitor, or I/O dependencies.

### 7.2 Planner Rules
- **Actionable doses**: Only doses with status `upcoming`, `due`, or `overdue` receive reminders. Doses with status `administered`, `not_applicable`, `conditional`, or `window_closed` do not.
- **Rolling window**: Only doses within `ROLLING_WINDOW_DAYS` (default 45) of the current date are planned.
- **Lead reminder**: `REMINDER_LEAD_DAYS` (default 3) before the recommended date.
- **On-date reminder**: On the recommended date itself.
- **Overdue nudges**: For overdue doses, a nudge every `NUDGE_INTERVAL_DAYS` (default 7) up to `MAX_NUDGES` (default 2).
- **Reminder time**: All reminders at `REMINDER_HOUR_LOCAL`:`REMINDER_MINUTE_LOCAL` (default 08:00), never in the past.
- **Grouping**: Doses of the same child due the same day are grouped into ONE notification.
- **Cap**: Total planned reminders capped at `MAX_PENDING` (default 60), nearest first. Dropped count is reported.
- **Deterministic IDs**: 32-bit integer notification IDs derived from `childId + targetDate + kind + vaccineCode + nudgeIndex` using FNV-1a hash.

### 7.3 Planner Constants (UNREVIEWED ENGINEERING DEFAULT)
All values in `src/lib/kepi/config.ts` marked "UNREVIEWED ENGINEERING DEFAULT" need clinician review:
- `REMINDER_LEAD_DAYS = 3`: Days before recommended date to notify caregiver.
- `ROLLING_WINDOW_DAYS = 45`: Planning horizon in days.
- `NUDGE_INTERVAL_DAYS = 7`: Days between overdue nudges.
- `MAX_NUDGES = 2`: Maximum number of overdue nudges per dose.
- `MAX_PENDING = 60`: Maximum total pending notifications.
- `REMINDER_HOUR_LOCAL = 8`, `REMINDER_MINUTE_LOCAL = 0`: Local time for reminders.

---

## 8. Reminder Scheduler (Capacitor Adapter)

### 8.1 Purpose
The reminder scheduler (`src/lib/reminders/scheduler.ts`) is the ONLY file in the vaccine engine with Capacitor dependencies. It adapts the planner's pure output to the device's local notification system.

### 8.2 Scheduler Functions
- `syncReminders(planned)`: Synchronizes planned reminders to the device. Requests permission, creates Android notification channel, cancels previous notifications, schedules new ones. Returns report with scheduled count, dropped count, and permission state.
- `cancelAll()`: Cancels all scheduled notifications from this app.
- `getPendingSummary()`: Returns count and list of pending notifications.
- `fireTestReminder()`: Fires a test notification in 1 minute (for dev tools).

### 8.3 Android Notification Channel
- Channel ID: `mamanamtoto-vaccines`
- Channel name: "Vaccine reminders"
- Visibility: `0` (VISIBILITY_PRIVATE) — content hidden on lock screen for child data privacy
- Importance: 4 (IMPORTANCE_DEFAULT)
- Sound, lights, vibration: enabled

### 8.4 Capacitor API Usage
- Uses `LocalNotifications.schedule()` with `at` (Date) and `allowWhileIdle: true` for inexact timing.
- Does NOT use exact alarm permissions (`SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM`) to avoid battery drain and Google Play policy restrictions.
- Permission requested automatically on Android 13+ (POST_NOTIFICATIONS) as of Capacitor 8.3.0.

### 8.5 When to Call syncReminders()
Call `syncReminders()` on:
- App launch
- After any immunization record change
- After any child record change
- After settings change

The function is idempotent and safe to call repeatedly.

### 8.6 Notification Text
- Generic text by default: "Mama na Mtoto: A vaccine is due" (with "coming up" and "overdue" variants)
- When `settings.show_child_name_in_notifications` is true, includes the child's name
- Swahili strings are marked "machine-drafted, needs native review"

---

## 9. iCalendar (ICS) Export

### 9.1 Purpose
The ICS export (`src/lib/reminders/ics.ts`) generates RFC 5545-compliant `.ics` calendar files so caregivers can add vaccine appointments to their preferred calendar apps without network calls.

### 9.2 Design Choices
- **All-day events**: Uses `DTSTART;VALUE=DATE` (not timed events). Rationale: Vaccines are administered anytime during clinic hours, not at a specific minute. Timed events would require timezone handling.
- **VALARM reminders**: 3 days before (lead) and morning of (on-date) using `TRIGGER:-P3D` and `TRIGGER:-PT0H` with `ACTION:DISPLAY`.
- **Stable UID**: `{childId}-{doseCode}@mamanamtoto.ke` per child+dose. Re-importing updates the existing event instead of creating duplicates.
- **SEQUENCE**: 0 initially (not tracked in current schema).
- **Line folding**: At 75 octets per RFC 5545.
- **Line endings**: CRLF per RFC 5545.

### 9.3 Caveats
Behavior in Google Calendar and phone calendar apps (iOS, Android, Samsung, etc.) has NOT been verified. Different calendar implementations may handle all-day events, reminders, and UID conflicts differently.

---

## 10. Assumptions Needing Review

The following engineering defaults are implemented and must be reviewed and signed off by a Kenyan pediatrician/clinician before clinical production deployment:

|| Parameter | Current Value | Location | Clinical Context & Rationale |
|| :--- | :--- | :--- | :--- |
|| `OVERDUE_AFTER_DAYS` | `14 days` | `src/lib/kepi/config.ts` | Grace period after recommended age before triggering overdue status. Allows for reasonable clinic scheduling delays. |
|| `DUE_SOON_DAYS` | `30 days` | `src/lib/kepi/config.ts` | Dashboard "due soon" horizon. Determines which upcoming doses are highlighted as coming soon. |
|| `REMIND_WHEN_PREVIOUS_UNRECORDED` | `true` | `src/lib/kepi/config.ts` | When true, later doses still get reminders if an earlier dose was never logged (caregiver may have forgotten to record it). |
|| `REMINDER_LEAD_DAYS` | `3 days` | `src/lib/kepi/config.ts` | Days before recommended date to schedule notification. Determines when caregiver sees reminder. |
|| `ROLLING_WINDOW_DAYS` | `45 days` | `src/lib/kepi/config.ts` | Planning horizon for reminders. Only doses within this window are scheduled. |
|| `NUDGE_INTERVAL_DAYS` | `7 days` | `src/lib/kepi/config.ts` | Days between overdue nudges. Frequency of reminders for overdue doses. |
|| `MAX_NUDGES` | `2` | `src/lib/kepi/config.ts` | Maximum number of overdue nudges per dose. Prevents excessive nagging. |
|| `MAX_PENDING` | `60` | `src/lib/kepi/config.ts` | Cap on total pending notifications. Prevents notification spam. |
|| `REMINDER_HOUR_LOCAL` | `8:00` | `src/lib/kepi/config.ts` | Local time for reminders. Determines when caregivers receive notifications. |
|| `CONTACT_3_4_INTERVAL_DAYS` | `28 days` | `src/lib/kepi/config.ts` | Contact 3 and 4 interval, derived from table text "4 weeks after...". |
|| `OPV_0_MAX_AGE_DAYS` | `14 days` | `src/data/kepi_schedule.json` | Maximum age for OPV birth dose. Per table: "within the first two weeks of life". |
|| `HPV_1_MAX_AGE_YEARS` | `14 years` | `src/data/kepi_schedule.json` | Maximum age for HPV_1 catch-up. Per table: "extend to 14 years for catch-up". |

---

## 11. Clinical Sign-Off Requirement Flags

- **KEPI Schedule**: `src/data/kepi_schedule.json` is transcribed from MOH Kenya 2023. Must be reviewed and signed off by a Kenyan pediatrician before release.
- **Swahili Names**: All `name_sw` fields are null and marked TODO. Need human translation and clinical review.
- **Configuration Constants**: All values in `src/lib/kepi/config.ts` marked "UNREVIEWED ENGINEERING DEFAULT" need clinician review.
- **Source Table Ambiguities**: The "same vaccine" and "later of" readings for dose date calculation, and the 28-day interpretation of "4 weeks after", are assumptions needing clinician confirmation.

---

## 12. Validation & Tests

### 12.1 Unit Tests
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
- Planner determinism, grouping, cap, window, id uniqueness
- ICS structure (CRLF, line folding, VALARM, all-day events)

### 12.2 Date Arithmetic Tests
Tests cover:
- addDays/addWeeks/addMonths/addYears
- End-of-month clamping (31 Aug + 6 months = 28/29 Feb)
- Leap year handling (29 Feb + 1 year = 28 Feb in non-leap year)
- Year boundary cases

---

## 13. Developer Test Page Guide (`/dev/kepi`)

### 13.1 Enabling the Developer Tools
In `.env.local` (or environment):
```bash
NEXT_PUBLIC_ENABLE_DEV_TOOLS=true
```
When enabled:
- The developer tool page is accessible at `/dev/kepi`.
- When set to `false`, `/dev/kepi` renders "Developer tools are disabled".

### 13.2 Features
- Child configuration (sex, DOB, area flags)
- Simulated "today" date for time-jumping testing
- Administered record entry with validation warnings
- Schedule computation with full dose table
- Dashboard grouping (overdue, due now, due soon, later, done, not applicable)
- Planned reminders list with grouping and cap info
- ICS calendar export preview
- Device actions (permission, schedule, cancel, test notification) — native only

### 13.3 Running and Testing on a Mobile Phone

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
4. Navigate to `/dev/kepi`.

### 13.4 Device Verification Report & Caveats
- **Verified via automated build & simulator tests**:
  - Next.js static export (`output: "export"`) loads correctly from Android local WebView assets.
  - Native file export uses `@capacitor/filesystem` (writing to `Directory.Cache`) and triggers the native OS share sheet via `@capacitor/share`. On web browsers, it cleanly falls back to standard Blob downloads.
- **Items needing physical device verification**:
  - OEM-specific file chooser behavior for `<input type="file">` across custom Android ROMs (Transsion HiOS/XOS, Samsung OneUI).
  - Local notification delivery on various Android versions and OEM skins.
  - ICS file import behavior in Google Calendar and phone calendar apps.
