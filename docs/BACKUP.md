# Backup and Restore — Mama na Mtoto

## File Format

Generic filename: `mama-na-mtoto-backup-YYYY-MM-DD.json` (no child names in the filename).

**Envelope (all backups):**

| Field | Value |
|---|---|
| `format` | `"mama-na-mtoto-backup"` |
| `format_version` | `1` |
| `schema_version` | Current migration ID at export time |
| `app_version` | semver from `package.json` |
| `created_at` | ISO 8601 UTC |
| `encrypted` | boolean |

**Plain backup:** envelope + `data` (see below) + `checksum` (SHA-256 hex of the serialised `data` value).

**Encrypted backup:** envelope + `kdf`, `iterations`, `cipher`, `salt` (base64, 16 bytes), `iv` (base64, 12 bytes), `ciphertext` (base64 AES-256-GCM output). The entire header plus `salt` and `iv` are bound as AES-GCM additional authenticated data (AAD), so any header field change causes authentication to fail.

## What is included

- `children` — all child profiles
- `visits` — all clinic visit measurements
- `indicator_results` — computed WHO Z-score rows for each visit
- `immunizations` — administered dose records
- `settings` — three keys only: `language`, `show_child_name_in_notifications`, `reminders_enabled`

## What is NOT included

- The database encryption key or any device secret
- The `reminders` table (rebuilt from the KEPI schedule after restore)
- Device-specific settings: `lock_enabled`, `battery_guidance_seen`, `last_backup_at`, `backup_prompt_snoozed_until`
- Any derived vaccine statuses or scheduled dates (computed at read time)

## Crypto parameters

| Parameter | Value | Note |
|---|---|---|
| Algorithm | AES-256-GCM | Web Crypto API |
| KDF | PBKDF2-HMAC-SHA256 | |
| Salt | 16 bytes random | |
| IV | 12 bytes random | |
| Iterations | **600 000** | UNREVIEWED ENGINEERING DEFAULT |
| Min password | 8 characters | |

> **PBKDF2 timing note:** 600 000 iterations is the current OWASP recommendation for PBKDF2-SHA-256 (as of 2024). Measured time in a browser (laptop) is typically 1-2 seconds. This was NOT measured on a low-end Android device or emulator. If the password step takes longer than ~3 seconds on the target hardware, reduce the iteration count and update this value. Flag for review before release.

## Restore rules

1. File size cap: 20 MB.
2. Check `format` name and `format_version` <= 1; refuse newer with a typed `BackupError`.
3. Check `schema_version` <= current migration ID; refuse newer schema.
4. If encrypted, derive key with PBKDF2; decryption failure (wrong password or ciphertext tamper) returns one generic error: "Wrong password or damaged file." No password recovery exists and the UI says so plainly.
5. Validate all content BEFORE touching the database: enums, date formats, numeric types, foreign-key integrity (every visit/result/dose refers to a child in this backup; no duplicate IDs; unique child+vaccine_code per child).
6. Show a summary (created date, children, visits, doses) and require explicit user confirmation.
7. Apply in one transaction: wipe then insert via importSnapshot. Any failure rolls back fully.
8. After a successful import exactly one importSnapshot change event is emitted so the reminders coordinator replans. Reminders will reappear after the next app open; they are not restored from the file.
9. Device-specific settings (lock_enabled, battery_guidance_seen, last_backup_at) are NOT overwritten.
10. After a successful restore, last_backup_at is not set (the restored file is not a new backup of this device).

## Limits and caveats

- **No password recovery.** A protected backup with a forgotten password cannot be restored.
- **Restore replaces everything.** There is no merge; the operation is wipe-then-insert.
- **"Last backup" semantics.** last_backup_at is set when the share sheet is invoked without error. The app cannot confirm the user saved the file. The UI says so explicitly.
- **WebView file picker.** <input type="file"> is used for restore on Android. Whether it opens successfully in the installed APK and can access files in Drive/Files has NOT been verified on a real device or emulator.

## Backup reminder prompt

A BackupReminderBanner appears on the home screen when there is data AND (last_backup_at is null and data has existed longer than 7 days, or last_backup_at is older than 30 days) AND the snooze period has not elapsed. "Remind me later" snoozes for 7 days. All thresholds are named constants marked UNREVIEWED ENGINEERING DEFAULT.

## Assumptions needing review

- PBKDF2 iteration count (600 000) must be timed on a representative low-end Android handset.
- Backup prompt thresholds (7-day initial, 30-day repeat, 7-day snooze) need product review.
- WebView <input type="file"> behaviour on Android 11-14 across major OEMs needs device testing.

## Manual test checklist

Before release, a human must verify on a physical device:

**a.** Create an unprotected backup and a password-protected backup; save each to Google Drive or the Files app.

**b.** Uninstall the app (or clear app storage), reinstall, restore each backup; confirm that children, clinic visits, growth charts, vaccine records, and reminders all return correctly. (Reminders return after the app replans on next open, not immediately.)

**c.** Enter a wrong password and present a file with a flipped byte; confirm each shows a clear error and leaves existing data untouched.

**d.** Confirm the file picker opens in the installed APK and can select a backup from both the device Files app and Google Drive.

**e.** Confirm the backup banner appears, snoozes on "Remind me later", and disappears after a successful backup.

**f.** Time the password derivation step on a low-end phone (target: under 3 seconds). If slower, adjust the iteration constant and update this doc.