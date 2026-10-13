# Mama na Mtoto — Architecture Decisions & Review Flags

This document records architectural decisions made during project scaffolding, along with items flagged specifically for user and clinical review.

---

## 1. Age Lookup Rule for Ages Between Table Rows

### Context
In the converted WHO age-based tables (`wfa`, `hcfa`, `lhfa`), data rows exist for discrete days:
- Days 0 to 91 in weekly increments (days 0, 7, 14, 21, 28, ..., 91)
- Days 122 to 1826 in monthly increments (days 122, 152, 183, 213, ..., 1826)

When a child is evaluated at an intermediate day (e.g. Day 10, Day 45, or Day 200), a lookup rule is required.

### Options
1. **Option A: Linear Interpolation of $L, M, S$ (Recommended)**
   - Linearly interpolates $L, M,$ and $S$ between the two nearest adjacent age rows:
     $$M(t) = M_1 + \frac{t - t_1}{t_2 - t_1} (M_2 - M_1)$$
   - *Pros*: Produces smooth, continuous Z-score curves; prevents artificial 0.2–0.5 SD step-jumps when a child ages by a single day; aligns with the continuous spline nature of WHO standards.
   - *Cons*: Intermediate $L, M, S$ numbers are interpolated, not taken verbatim from a printed row.
2. **Option B: Nearest Row Matching**
   - Rounds the child's age in days to the closest discrete reference row.
   - *Pros*: Every lookup matches an exact row from the printed WHO table.
   - *Cons*: Causes artificial discontinuous steps on boundary days.

### Decision & Review Flag
- **Decision**: Linear interpolation of $L, M, S$ parameters between the enclosing day rows is proposed as the default in `lookupLms()`.
- **Review Flag**: **[NEEDS USER/CLINICIAN CONFIRMATION]** Please review and confirm whether linear interpolation is preferred or if nearest-row discrete matching is mandated by local MOH 216 guidelines.

---

## 2. 13-Week / 5-Year Source File Split & Length/Height Transition

### Context
WHO publishes age-based tables across split files.
- For Weight-for-Age and Head Circumference-for-Age:
  - 0–13 weeks file (weekly)
  - 0–5 years file (monthly)
- For Length/Height-for-Age:
  - 0–13 weeks file (weekly, recumbent length)
  - 0–2 years file (monthly, recumbent length)
  - 2–5 years file (monthly, standing height)

### Overlap & Disagreement Findings
1. **Week 0 vs Month 0**: In all indicators, Week 0 and Month 0 are identical down to all decimal digits.
2. **Weeks 1–13 vs Months 1–3**: Weeks provide weekly granularity (days 7, 14, 21, 28, etc.), whereas months provide monthly points (month 1 = 30.4375 days, month 2 = 60.875 days). Month 3 (91.3 days) and Week 13 (91 days) differ by only 0.3 days, resulting in negligible difference ($< 0.01$ kg or cm).
3. **Month 24 Recumbent Length vs Standing Height**:
   - `lhfa_*_0-to-2-years_zscores.xlsx` Month 24 median ($M$) = 87.8161 cm (Boys)
   - `lhfa_*_2-to-5-years_zscores.xlsx` Month 24 median ($M$) = 87.1161 cm (Boys)
   - Disagreement: Exactly 0.7000 cm. Standing height is 0.7 cm less than recumbent length due to gravity-induced spinal compression.

### Decision
- Days 0 to 91 are sourced from the 13-week table.
- Days 122 to 1826 are sourced from the monthly tables (Month 4 to 60).
- For LHFA:
  - Days 0 to 731 (weeks 0–13 and months 4–24) are classified as `measurement_type: "length"`.
  - Days 761 to 1826 (months 25–60) are classified as `measurement_type: "height"`.
  - The `visits` table explicitly stores `length_measured_lying: boolean` so that if a child $\ge 24$ months is measured lying down or a child $< 24$ months is measured standing, the 0.7 cm WHO clinical correction can be applied.

---

## 3. Biometric / PIN Lock Plugin Choice

### Selection: `@aparajita/capacitor-biometric-auth` (v10.0.0)
### Rationale
1. **Capacitor 8 Support**: Directly supports Capacitor 8.x modern Android runtime.
2. **Device Credential Fallback**: Supports both biometric hardware (fingerprint/face) and device credentials (PIN/pattern/password), allowing caregivers on devices without fingerprint sensors to still protect records.
3. **Web Mock Mode**: Includes web simulation mode, allowing authentication flows to be developed and tested in browser `next dev` without native Android hardware.
4. **Granular Error Taxonomy**: Differentiates between hardware unavailable, biometrics not enrolled, user cancellation, and authentication lockout.

---

## 4. Internationalization (i18n) Library Choice

### Selection: `i18next` (v26.4.2) + `react-i18next` (v17.0.15)
### Rationale
1. **Static Export Compatibility**: Next.js static export (`output: 'export'`) does not support Next.js middleware, server-side locale cookies, or headers. `i18next` runs completely client-side in the browser and Android WebView with zero server runtime dependencies.
2. **100% Offline**: All English (`en.json`) and Kiswahili (`sw.json`) message bundles are compiled statically into the client bundle.
3. **Instant Runtime Switching**: Allows caregivers to switch instantly between English and Kiswahili without reloading the page or requiring network connectivity.

---

## 5. Android INTERNET Permission Investigation

### Result: The `INTERNET` permission CANNOT be removed.
### Technical Explanation
- In Capacitor Android, the web application assets are served within an Android `WebView`.
- Android treats the WebView's communication with local assets (even via `localhost` or `http://localhost`) as network activity through the OS network stack.
- Removing `android.permission.INTERNET` from `AndroidManifest.xml` causes Android WebView to block local communication, breaking asset loading.
- **Privacy Enforcement**: Since `INTERNET` must remain in `AndroidManifest.xml` for WebView asset loading, offline-first privacy is enforced strictly by:
  1. No remote API calls or `fetch()` endpoints in application code.
  2. No third-party network SDKs, analytics, or trackers installed.
  3. No cloud backup configuration in `network_security_config.xml`.

---

## 6. Android Auto Backup Disabled

### Implementation
- `android:allowBackup="false"` in `AndroidManifest.xml`
- `android/app/src/main/res/xml/data_extraction_rules.xml` excluding cloud-backup and device-transfer
- `android/app/src/main/res/xml/backup_rules.xml` excluding databases, shared preferences, and files
- **Result**: Android Google Drive cloud auto-backup is disabled. Child health records will never be copied to Google cloud services.

---

## 7. Placeholder App ID

- **Current Placeholder**: `ke.mamanamtoto.app`
- **Review Flag**: **[NEEDS USER CONFIRMATION]** Please confirm whether `ke.mamanamtoto.app` is your final Google Play package ID, or specify the desired package name.

---

## 8. Clinical Sign-Off Requirement Flags

- **KEPI Schedule**: `src/data/kepi_schedule.json` is transcribed from MOH Kenya 2023. Must be reviewed and signed off by a Kenyan pediatrician before release.
- **MUAC Thresholds**: Fixed cutoffs ($< 11.5\text{ cm}$ SAM, $11.5\text{–}12.4\text{ cm}$ MAM, $\ge 12.5\text{ cm}$ Normal) must be verified against current Kenya National Nutrition Guidelines.

---

## 9. Weight-for-Length/Height Discrete Row Lookup Mode

### Context
In WHO weight-for-length (`wfl`) and weight-for-height (`wfh`) tables, values are listed at discrete 0.5 cm intervals (e.g. 50.0 cm, 50.5 cm, 51.0 cm). When a child is measured at intermediate values (e.g. 50.2 cm), a lookup policy is required.

### Decision
- Default implementation uses linear interpolation between adjacent 0.5 cm rows for smooth Z-score progression without abrupt jumps.
- Configured in `src/lib/growth/config.ts` under `WF_LOOKUP_MODE = "interpolate"`.
- Documented in `docs/GROWTH_ENGINE.md` for clinical review.

---

## 10. WHO Tail Adjustment Restricted to Weight-Based Indicators

### Context
WHO Child Growth Standards specify a restricted cubic spline tail adjustment when $|Z| > 3$ to account for right-skewness of weight distributions.

### Decision
- Tail adjustment is applied strictly to `WAZ` and `WHZ` when $|Z_{\text{raw}}| > 3$.
- `HAZ` and `HCZ` follow standard symmetric Gaussian transformations without tail adjustment, per official WHO specifications.

---

## 11. Developer Test Page Architecture & Mobile File Sharing

### Context
The developer test page (`/dev/growth`) allows verification of calculation engines, batch comparisons, and self-checks. It must run securely in production builds and offline on mobile.

### Decision
- Gated behind `NEXT_PUBLIC_ENABLE_DEV_TOOLS=true`. When disabled, the route is inactive and no link appears on the home screen.
- State is 100% in-memory; no persistence to local databases.
- File export and download on native Android utilizes `@capacitor/filesystem` (writing to cache) combined with `@capacitor/share` for native OS sharing, with automatic Blob download fallback in web browsers.
- `next.config.ts` includes `trailingSlash: true` to ensure static page resolution inside Android local WebView assets.
- **KEPI Engine Configuration**: All constants in `src/lib/kepi/config.ts` marked "UNREVIEWED ENGINEERING DEFAULT" need clinician review. See `docs/KEPI_ENGINE.md` section 10 for the full list.

---

## 12. KEPI Immunization Engine Architecture

### 9.1 Derived Status is Never Stored
- Vaccine dose status (administered, due, overdue, etc.) and scheduled immunization dates are NEVER persisted in SQLite.
- They are computed at read-time from administered records plus the KEPI schedule in `src/data/kepi_schedule.json`.
- This ensures that schedule updates (e.g., new MOH guidance) immediately apply to all children without data migration.

### 9.2 Schedule is Data, Not Code
- The vaccine schedule lives in `src/data/kepi_schedule.json`, not in TypeScript code.
- This allows clinicians to review and update the schedule without touching the engine logic.
- Versioning is tracked via `schedule_version` in the data file.

### 9.3 Do Not Add Doses or Limits Not in Source
- Do not add maximum ages the source table does not state (e.g., rotavirus age limits that may exist in full MoH guidance but are not in the transcribed table).
- All such additions must be confirmed by a clinician and documented in `docs/KEPI_ENGINE.md`.

### 9.4 Dev-Only ICS Parser Library: `node-ical` (v0.27.3, Apache-2.0)
- **Selection**: `node-ical` added as a `devDependency` for test validation.
- **Rationale & License**: Open source under Apache-2.0 license, widely maintained with synchronous parsing (`node-ical.sync.parseICS`), and strictly used inside test harnesses (`tests/unit/reminders/ics.test.ts`). Zero runtime bundle impact. Validates RFC 5545 adherence (VEVENT, VALUE=DATE, VALARM alarms, UID format).

---

## 13. SQLite Plugin Selection

### Selection: `@capacitor-community/sqlite` (v8.1.1)

`DECISIONS.md` section 3 (setup) referenced this plugin. It is installed and active.

### Rationale
- Widely used, actively maintained Capacitor v6/v7 compatible plugin.
- Built-in SQLCipher support for at-rest encryption without additional native libraries.
- Provides `SQLiteConnection` wrapper with `createConnection`, `checkConnectionsConsistency`, `retrieveConnection` — enabling idempotent open/close on hot reload.
- Compatible with `output: "export"` when imported dynamically (client-only).

---

## 14. Node Test Driver Choice (CI)

### Selection: `node:sqlite` (Node built-in, available since Node 22.5.0)

### Rationale
- Zero additional dependencies: no native compilation, no WASM, no extra install.
- Works on Windows CI without platform-specific build steps.
- Synchronous API wraps cleanly into async `SqlDriver` interface.
- The repo's Node version (confirmed via `node --version`) is 22+. If a future CI job uses Node < 22, fall back to `sql.js` (pure WASM) and update this section.
- **Caveat**: `node:sqlite` is marked experimental as of Node 22; the `ExperimentalWarning` is suppressed in test output with `--no-warnings` if needed.

---

## 15. SQLite Encryption Design and Key Lifecycle

### Decision
- Encryption at rest via SQLCipher, configured through the `@capacitor-community/sqlite` plugin.
- Build-time flag: `NEXT_PUBLIC_DB_ENCRYPTION` (default `"true"` on native; set `"false"` only for development).
- Key generation: a random 32-byte key generated with `crypto.getRandomValues` on first run.
- Key storage: the plugin's own passphrase storage (`setEncryptionSecret` / `checkEncryptionSecret`), which on Android 6+ uses the Android Keystore via `EncryptedSharedPreferences`. This is hardware-backed on devices with a Trusted Execution Environment. Never stored in localStorage, plain Preferences, or logs.
- Encryption is decided at database CREATION. The plugin does not support converting an existing unencrypted database to encrypted in-place without data migration. If an existing unencrypted database is detected (e.g., on first upgrade from a non-encrypted build), the app must wipe and recreate, requiring explicit user confirmation. **[NEEDS REVIEW before enabling encryption in production]**.
- Database-unavailable state: if the key is missing, wrong, or the database cannot be opened, the app enters an explicit `"error"` state via `DatabaseProvider`. The UI shows a typed error message (no personal data). Recovery path: restore from backup (future track), or reset via "Wipe all data" after explicit confirmation. The app NEVER auto-deletes data.

### Auto Backup
- Auto Backup remains disabled as per Decision 6 (`android:allowBackup="false"` in `AndroidManifest.xml`).
- The SQLite database file and the Keystore-backed key are therefore not copied to Google Drive.
- **[NEEDS VERIFICATION on real device]**: Confirm that `adb backup` and the Auto Backup service do not capture the database file at `/data/data/ke.mamanamtoto.app/databases/mama_na_mtoto.db`.

---

## 16. Repository Access Policy

### Rules (enforce in code review)
- Repositories are accessed ONLY via the `useRepositories()` hook or the `Database` interface obtained from `getDatabaseProvider().getDatabase()`.
- No component, page, or service imports a concrete repository class (`SqliteChildrenRepository`, `InMemoryChildrenRepository`, etc.) directly.
- The `syncReminders` scheduler receives a `RemindersRepository` instance from the caller; it does not import one itself.
- Migrations are **immutable once committed**. Never edit an existing migration file. Add new numbered files for every change. Rolling back is not supported — write migrations carefully.
- Derived values (vaccine status, scheduled dates, due/overdue flags) are NEVER stored in SQLite. Compute at read-time from raw facts.
- Never log row contents, names, dates of birth, or measurements. Logs may contain row counts, table names, and schema versions only.

---

## 17. Reminder Permissions, Inexact Alarms, and Settings Recovery

### Capacitor Local Notifications behavior

- The official Capacitor Local Notifications v8 documentation says `isExactNotification` defaults to `true` on `schedule()`, and the plugin manifest declares `SCHEDULE_EXACT_ALARM`. This conflicts with this app's no-exact-alarm requirement.
- The app explicitly sets `isExactNotification: false` on every scheduled reminder, including the test reminder, and removes `android.permission.SCHEDULE_EXACT_ALARM` from the merged manifest with a manifest merger rule. No `USE_EXACT_ALARM` permission is added.
- Android 13+ notification permission is checked and requested only after the caregiver sees the in-app explanation and chooses to continue. The adapter never requests permission as a side effect of synchronization.
- Capacitor Local Notifications v8 includes `LocalNotificationRestoreReceiver`, listening for `LOCKED_BOOT_COMPLETED`, `BOOT_COMPLETED`, and `QUICKBOOT_POWERON`, with `RECEIVE_BOOT_COMPLETED`. Its implementation restores stored scheduled notifications after boot and moves overdue one-shot notifications to roughly 15 seconds after restore/unlock. This is plugin behavior, not a device-level guarantee; real-device verification is still required.

### Settings launcher dependency

- Added `@capawesome/capacitor-settings-launcher` v0.1.2 (MIT). The vendor documentation lists active support for Capacitor 8+ and `openNotificationSettings()` for Android/iOS; iOS requires version 16+ for that method. It is used only after an explicit caregiver action to recover a denied or revoked notification permission. It uses official platform settings APIs and does not require manifest changes.
- `@capacitor/device` is an official Capacitor plugin and is used only to read the platform manufacturer for battery guidance.

### Android timing limits

- Android documentation recommends inexact alarms for work without a strict timing guarantee. Android 12+ can deliver an inexact alarm up to one hour after its requested time, with additional deferral under battery saver/Doze.
- Capacitor documents that `allowWhileIdle` alarms can fire only once per 9 minutes per app while in Doze. Reminder timestamps are approximate and are not medical or clinic appointment guarantees.

---

## 18. Privacy Screen Plugin Selection

### Selection: `@capacitor/privacy-screen` (v2.0.1)

### Rationale
1. **Official and Maintained**: Official plugin (`@capacitor/privacy-screen`) maintained by the Ionic / OutSystems core ecosystem with Capacitor 8.x compatibility (`peerDependencies: @capacitor/core >= 8.0.0`).
2. **Recent-Apps and Screenshot Protection**: On Android, sets `FLAG_SECURE` on the window when lock is enabled. This conceals sensitive child health records in the OS multitasking/recent-apps carousel and prevents unauthorized screenshots on shared devices.
3. **Dynamic State Management**: Activated dynamically via `PrivacyScreen.enable()` when the app lock is enabled, and deactivated via `PrivacyScreen.disable()` when app lock is turned off or after app reset.
4. **Static Export Safe**: Imported dynamically and only on native Android platforms (`Capacitor.isNativePlatform()`), completely decoupling from Next.js static export builds (`output: 'export'`).


