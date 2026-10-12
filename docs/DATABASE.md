# Mama na Mtoto — Database Architecture

> **Privacy**: This document must never contain real or realistic child health data.
> All example values are clearly synthetic.

---

## 1. Inventory and Gaps (Step 0 output)

### Starting-point schema (migration 001)

| Table | Columns | Notes |
|---|---|---|
| `children` | id, first_name, last_name, sex, date_of_birth, gestational_age_weeks, birth_weight_kg, birth_length_cm, birth_head_circumference_cm, created_at, updated_at | No area flags |
| `visits` | id, child_id, visit_date, age_in_days, weight_kg, length_height_cm, length_measured_lying, head_circumference_cm, muac_cm, bilateral_oedema, clinical_notes, created_at | |
| `indicator_results` | id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at | Long-format, one row per indicator |
| `immunizations` | id, child_id, vaccine_code, dose_number, date_administered, batch_number, facility_name, notes, created_at | No UNIQUE constraint |
| `reminders` | id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at | |
| `settings` | key, value, updated_at | |

### Gaps identified vs. requirements

| Gap | Resolution |
|---|---|
| No `malaria_vaccine_area` / `yellow_fever_area` columns on `children` | Added via migration 002 (ALTER TABLE, default `'unknown'`) |
| No `schema_migrations` table | Added via migration 003 (bootstrap: created before any migration runs) |
| `immunizations` lacked UNIQUE(child_id, vaccine_code, dose_number) | Added via migration 004 (table-rebuild pattern, SQLite does not support ADD CONSTRAINT) |
| No React context / hook for database access | Added `src/lib/db/context.tsx` |
| No developer test page for database operations | Added `src/app/dev/database/page.tsx` |
| No `DATABASE.md` | This file |

---

## 2. Final Schema

### `children`

```sql
CREATE TABLE children (
  id                        TEXT PRIMARY KEY NOT NULL,
  first_name                TEXT NOT NULL,
  last_name                 TEXT NOT NULL,
  sex                       TEXT NOT NULL CHECK(sex IN ('male', 'female')),
  date_of_birth             TEXT NOT NULL,            -- YYYY-MM-DD
  gestational_age_weeks     REAL NOT NULL,
  birth_weight_kg           REAL NOT NULL,
  birth_length_cm           REAL,
  birth_head_circumference_cm REAL,
  malaria_vaccine_area      TEXT NOT NULL DEFAULT 'unknown'
                              CHECK(malaria_vaccine_area IN ('yes','no','unknown')),
  yellow_fever_area         TEXT NOT NULL DEFAULT 'unknown'
                              CHECK(yellow_fever_area IN ('yes','no','unknown')),
  created_at                TEXT NOT NULL,            -- ISO-8601 UTC
  updated_at                TEXT NOT NULL
);
```

### `visits`

```sql
CREATE TABLE visits (
  id                   TEXT PRIMARY KEY NOT NULL,
  child_id             TEXT NOT NULL,
  visit_date           TEXT NOT NULL,              -- YYYY-MM-DD
  age_in_days          INTEGER NOT NULL,
  weight_kg            REAL,
  length_height_cm     REAL,
  length_measured_lying INTEGER NOT NULL DEFAULT 1
                          CHECK(length_measured_lying IN (0, 1)),
  head_circumference_cm REAL,
  muac_cm              REAL,
  bilateral_oedema     INTEGER NOT NULL DEFAULT 0
                          CHECK(bilateral_oedema IN (0, 1)),
  clinical_notes       TEXT,
  created_at           TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);
CREATE INDEX idx_visits_child_date ON visits(child_id, visit_date);
```

### `indicator_results`

```sql
CREATE TABLE indicator_results (
  id                TEXT PRIMARY KEY NOT NULL,
  visit_id          TEXT NOT NULL,
  child_id          TEXT NOT NULL,
  indicator         TEXT NOT NULL
                      CHECK(indicator IN ('wfa','haz','whz','hcz','muac')),
  z_score           REAL,                          -- NULL for MUAC
  classification    TEXT NOT NULL,
  reference_version TEXT NOT NULL,                 -- e.g. '2006.1'
  calculated_at     TEXT NOT NULL,
  FOREIGN KEY (visit_id)  REFERENCES visits(id)    ON DELETE CASCADE,
  FOREIGN KEY (child_id)  REFERENCES children(id)  ON DELETE CASCADE
);
CREATE INDEX idx_indicator_results_child ON indicator_results(child_id, indicator);
```

### `immunizations`

```sql
CREATE TABLE immunizations (
  id               TEXT PRIMARY KEY NOT NULL,
  child_id         TEXT NOT NULL,
  vaccine_code     TEXT NOT NULL,
  dose_number      INTEGER NOT NULL,
  date_administered TEXT NOT NULL,                -- YYYY-MM-DD
  batch_number     TEXT,
  facility_name    TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  UNIQUE(child_id, vaccine_code, dose_number)     -- prevents duplicate doses
);
CREATE INDEX idx_immunizations_child ON immunizations(child_id, vaccine_code, dose_number);
```

> **CRITICAL**: Only **administered** records are stored. Derived vaccine status, scheduled dates, due/overdue flags are **never** persisted.

### `reminders`

```sql
CREATE TABLE reminders (
  id              TEXT PRIMARY KEY NOT NULL,
  child_id        TEXT NOT NULL,
  reminder_type   TEXT NOT NULL,
  target_date     TEXT NOT NULL,                  -- YYYY-MM-DD
  title           TEXT NOT NULL,
  description     TEXT,
  is_acknowledged INTEGER NOT NULL DEFAULT 0
                    CHECK(is_acknowledged IN (0, 1)),
  notification_id INTEGER,
  created_at      TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);
CREATE INDEX idx_reminders_target ON reminders(target_date, is_acknowledged);
```

### `settings`

```sql
CREATE TABLE settings (
  key        TEXT PRIMARY KEY NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### `schema_migrations`

```sql
CREATE TABLE schema_migrations (
  version    INTEGER PRIMARY KEY NOT NULL,
  name       TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
```

---

## 3. Repository Methods Summary

| Repository | Method | Notes |
|---|---|---|
| `ChildrenRepository` | `create`, `findById`, `findAll`, `update`, `delete` | `findAll` ordered by `created_at DESC`; `delete` cascades |
| `VisitsRepository` | `create`, `findById`, `findByChildId`, `findAll`, `update`, `delete` | `findByChildId` ordered by `visit_date ASC` |
| `IndicatorResultsRepository` | `createMany`, `findByVisitId`, `findByChildId`, `deleteByVisitId`, `replaceForVisit` | `replaceForVisit` is atomic (delete+insert in one transaction) |
| `ImmunizationsRepository` | `create`, `findByChildId`, `delete`, `deleteRecord`, `clear` | `create` throws `ConstraintError` on duplicate dose |
| `RemindersRepository` | `create`, `findByChildId`, `findPending`, `markAcknowledged`, `delete`, `replaceAll`, `clear` | `replaceAll` is atomic; integrated with `scheduler.ts` (`syncReminders`, `syncAllReminders`) |
| `SettingsRepository` | `get`, `set`, `delete`, `getAll` | `set` upserts; all values are strings |
| `Database` | `wipeAll`, `getSnapshot` | `wipeAll` in one transaction; `getSnapshot` returns all rows typed |


---

## 4. SqlDriver Design

```
SqlDriver (interface)
  ├─ NodeSqliteDriver  — node:sqlite (CI / Vitest, :memory: or file)
  └─ CapacitorSqliteDriver — @capacitor-community/sqlite (native Android only)
```

### Interface surface

```typescript
interface SqlDriver {
  open(): Promise<void>;
  close(): Promise<void>;
  execute(sql: string): Promise<ExecuteResult>;          // DDL, no params
  run(sql: string, params?: unknown[]): Promise<ExecuteResult>;  // DML
  query(sql: string, params?: unknown[]): Promise<QueryResult>;  // SELECT
  beginTransaction(): Promise<void>;
  commitTransaction(): Promise<void>;
  rollbackTransaction(): Promise<void>;
  isTransactionActive(): Promise<boolean>;
}
```

### Design invariants
- Foreign keys enabled (`PRAGMA foreign_keys = ON`) on every `open()`.
- All multi-step writes use explicit transactions that roll back fully on failure.
- Typed errors only — `DbOpenError`, `MigrationError`, `ConstraintError`, `NotFoundError` — never raw plugin exceptions.
- Error messages contain no personal data (names, dates, measurements). Allowed: counts, table names, schema versions.

---

## 5. Migration Policy

### Rules (immutable once committed)

1. **Never edit** an existing migration file after it has been committed.
2. **Add new files** for every schema change. Pick the next sequential version number.
3. **Rolling back is not supported.** Write migrations carefully; test on a copy of the database first.
4. The migration runner is **idempotent**: running it twice on the same database is a no-op.
5. If the database version is **newer than the app** (downgrade), the runner throws `MigrationError` and refuses to touch data.
6. Each migration runs in its **own transaction**. A failure rolls back completely and leaves `schema_migrations` unchanged for that version.

### How to add a migration

1. Create `src/lib/db/migrations/NNN_descriptive_name.sql` with the SQL.
2. Add an entry to the `MIGRATIONS` array in `src/lib/db/migrations/index.ts`:
   ```typescript
   { id: NNN, name: "NNN_descriptive_name", sql: `...` }
   ```
3. Write a migration test in `tests/unit/db/migrations.test.ts` covering the new migration.
4. Run `npm test` and confirm all tests pass.

---

## 6. Encryption Design and Key Lifecycle

See `docs/DECISIONS.md` § 15 for the full design rationale.

### Summary

- SQLCipher at-rest encryption via `@capacitor-community/sqlite` plugin.
- Enabled by default on native (`NEXT_PUBLIC_DB_ENCRYPTION !== "false"`).
- Key: 32-byte random, generated with `crypto.getRandomValues` on first run.
- Key storage: plugin's `setEncryptionSecret` → Android Keystore (`EncryptedSharedPreferences`). Hardware-backed on Android 6+ with TEE.
- Key is **never** stored in localStorage, plain Preferences, logs, or the repository.

### First-run key setup (native only)

```
CapacitorSqliteDriver.open()
  └─ ensureEncryptionKey(sqlite)  [src/lib/security/encryption-key.ts]
       ├─ isEncryptionKeyStored() = true  → open with existing hardware-backed secret
       └─ isEncryptionKeyStored() = false → generate 256-bit key via crypto.getRandomValues, sqlite.setEncryptionSecret(key), open
```

> **Implementation note**: the key-generation and `setEncryptionSecret` call is handled via `src/lib/security/encryption-key.ts` called inside `CapacitorSqliteDriver.open()` on native. The key bytes never leave the secure process or reach logs.


### On key loss

If the encryption key is lost (e.g., full factory reset, corrupted Keystore):
1. The database cannot be decrypted.
2. `DatabaseProvider` enters `status: "error"` with a `DbOpenError`.
3. The app shows the error state (no crash).
4. Recovery options:
   - Restore from backup (future backup track).
   - Or: display "Wipe and reset" — destroys the old unreadable database file and reinitialises. Requires **explicit user confirmation**; never auto-triggered.

---

## 7. Failure States and Recovery Path

| State | Trigger | UI | Recovery |
|---|---|---|---|
| `loading` | Between app start and migration completion | Loading indicator | Wait |
| `ready` | Migrations applied successfully | Normal app | N/A |
| `error` (migration failed) | `MigrationError` thrown | Error screen with sanitised message | Report to developer; do not attempt data recovery automatically |
| `error` (key missing/wrong) | `DbOpenError` on encrypted open | Error screen with "Database locked" | User chooses: restore backup (future), or wipe & reset |
| `error` (downgrade) | DB version > app version | Error screen with "App is outdated" | Update the app |

---

## 8. Assumptions Needing Review

1. **Encryption key storage**: the `setEncryptionSecret` API in `@capacitor-community/sqlite` stores the passphrase in `EncryptedSharedPreferences`. This **must be confirmed on a real device** with hardware attestation to ensure Android Keystore backing. If it falls back to software-backed storage on older devices, the security guarantee is weaker.
2. **Auto Backup exclusion**: `android:allowBackup="false"` is set. Confirm with `adb backup` that the SQLite file and Keystore entries are not copied. See Decision 6.
3. **Encryption at database creation**: the plugin does not support converting an existing plain database. Migration from a non-encrypted to encrypted build requires a wipe. The migration path must be designed and confirmed before production release.
4. **`NEXT_PUBLIC_DB_ENCRYPTION` default**: currently defaults to `"true"` in the native driver; `"false"` should be the default in dev `.env.local` to avoid accidental encryption in simulator builds.
5. **`node:sqlite` stability**: marked experimental in Node 22. Monitor for breaking API changes before a production CI freeze.
6. **`checkConnectionsConsistency` behaviour**: the exact semantics of this plugin method on hot reload in Capacitor 8 must be verified on a real Android device or emulator. The implementation falls back to `retrieveConnection` when the connection already exists.

---

## 9. Manual Device Verification Checklist

Run these steps on a debug build connected via ADB before production release.

### 9.1 Data survives force-stop and phone restart

1. Open the app. Use the Database dev page (`/dev/database`) to create a child with synthetic data.
2. Force-stop the app: Settings → Apps → Mama na Mtoto → Force stop.
3. Reopen the app. Navigate to Database dev page.
4. **Expected**: the child row is still listed. Pass/Fail: ___

5. Restart the phone.
6. Reopen the app.
7. **Expected**: child row still listed. Pass/Fail: ___

### 9.2 Database file is encrypted

Pull the database file from the device (requires a debug build):

```powershell
# Windows PowerShell
adb shell run-as ke.mamanamtoto.app cp /data/data/ke.mamanamtoto.app/databases/mama_na_mtoto.db /data/local/tmp/
adb pull /data/local/tmp/mama_na_mtoto.db .\mama_na_mtoto.db

# Check that it does NOT start with the plain SQLite header "SQLite format 3"
$bytes = [System.IO.File]::ReadAllBytes(".\mama_na_mtoto.db")
$header = [System.Text.Encoding]::ASCII.GetString($bytes[0..15])
$header   # Should NOT contain "SQLite format 3"
```

**Expected** (encrypted): first 16 bytes are random binary — no readable SQLite header.  
**Failure** (unencrypted): output is `SQLite format 3`

Pass/Fail: ___

### 9.3 Clearing app data resets cleanly

1. Settings → Apps → Mama na Mtoto → Storage → Clear data.
2. Reopen the app.
3. **Expected**: app starts fresh — no error, no crash, no old data.

Pass/Fail: ___

### 9.4 Database-unavailable state appears correctly

> ⚠️ This test is destructive. Only do it on a test device with no real data.

1. Open the app and create synthetic data.
2. Force-clear the Keystore entries using ADB (advanced — requires root or a test build that exposes a "corrupt key" dev action).
3. Alternatively, install a fresh build with a *different* encryption key to simulate key mismatch.
4. **Expected**: app shows the "Database locked" / error state, does not crash, does not auto-delete data.

Pass/Fail: ___

---

## 10. Packages Added (SQLite Track)

No new runtime packages were added in this track. The following packages were already present:

| Package | Version | License | Role |
|---|---|---|---|
| `@capacitor-community/sqlite` | 8.1.1 | MIT | SQLite plugin with SQLCipher |
| `@capacitor/core` | (installed) | MIT | Platform detection |

The `node:sqlite` module is a Node.js built-in (no separate package to install).
