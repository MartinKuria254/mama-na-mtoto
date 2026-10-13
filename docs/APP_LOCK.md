# Mama na Mtoto — App Lock Specification & Verification

Offline-first screen lock designed to prevent casual unauthorized access on shared mobile devices.

---

## 1. Storage & Architecture

The app lock follows a single-source-of-truth model isolated from application databases and backups:

| Data Element | Storage Location | Notes |
| :--- | :--- | :--- |
| **Lock Record** | Native isolated private filesystem (`Directory.Data/.app_lock.json`) | Single source of truth. Contains `{ version, salt, pin_hash, iterations, failed_attempts, locked_until, biometric_enabled }`. Never stored in SQLite or backups. |
| **Settings Mirror** | SQLite `settings` table (`lock_enabled`) | Mirrored for fast UI state queries only. Reconciled and repaired on initialization if it disagrees with the lock file. |
| **Auto-Lock Delay** | SQLite `settings` table (`lock_auto_delay_seconds`) | Caregiver preference: `0` (immediately), `30` (30 seconds), or `300` (5 minutes). Defaults to 30 seconds. |

### Fail-Closed Principle
If the secure lock record cannot be read, contains invalid syntax, or is corrupted while the lock flag indicates enabled, the app fails closed. The lock screen is displayed with only the **Forgot PIN** reset flow available; sensitive child records are never rendered.

---

## 2. Cryptographic Parameters & Benchmark

- **Algorithm**: PBKDF2 with HMAC-SHA-256 via Web Crypto (`SubtleCrypto`).
- **Salt**: 16 bytes cryptographically secure random values (`crypto.getRandomValues`).
- **Iteration Count**: `100_000` iterations (`LOCK_PBKDF2_ITERATIONS`, named constant).
- **Comparison**: Constant-time byte-by-byte comparison helper to prevent timing attacks.
- **Measured Time**: ~36 ms in Node.js Web Crypto; measured under 100 ms on standard mobile runtime, well within the target threshold of $< 1$ second.

---

## 3. Attempt Throttling

Failed PIN attempts trigger escalating lockout delays persisted across app restarts and force-stops:

| Consecutive Failures | Lockout Duration | Behavior |
| :--- | :--- | :--- |
| 1–4 attempts | 0 seconds | Immediate re-try allowed with failure counter incremented |
| 5 attempts | 30 seconds | Keypad disabled; real-time countdown timer shown |
| 6 attempts | 1 minute (60s) | Keypad disabled; 60s countdown |
| 7 attempts | 5 minutes (300s) | Keypad disabled; 300s countdown |
| 8 attempts | 15 minutes (900s) | Keypad disabled; 900s countdown |
| 9+ attempts | 1 hour (3600s) | Keypad disabled; 1 hour lockout for each subsequent failure |

- **Success Reset**: Entering the correct PIN immediately clears `failed_attempts` and resets `locked_until` to `null`.
- **Clock Rollback Protection**: If the device system clock moves backwards during an active lockout, the lockout remains in force and is never shortened.
- **No Automatic Wipe**: The app never wipes data automatically after failed attempts.

---

## 4. Auto-Lock & Suspension Rules

### Lifecycle
- **Cold Start**: If the lock is enabled, the app starts in the `locked` state. App content is **not rendered** in the DOM until unlocked (gated by `LockGate`). Database and background reminders continue operating normally.
- **Backgrounding / Resume**: When the app returns from background, it automatically locks if elapsed background time exceeds the configured threshold (`0s`, `30s`, or `5m`).

### Flow Suspension (`withLockSuspended`)
To prevent locking mid-flow when paused by system dialogs initiated by the app itself, operations are wrapped in `withLockSuspended(fn)`:
- Backup export (system share sheet / file picker)
- Restore file pick (system document picker)
- Calendar export (system share sheet)
- Notification permission dialogs
- Biometric authentication prompt

Each suspension is bound to a short-lived token and bounded by a hard safety timeout (`60_000 ms`) so the app cannot remain indefinitely suspended if an OS activity crashes or does not return.

---

## 5. Biometric Authentication

- Uses `@aparajita/capacitor-biometric-auth`.
- Offered only if native hardware is available and biometrics are enrolled.
- **Setup Verification**: Requires one successful fingerprint confirmation at enable time before activation.
- **Convenience Unlock**: Biometrics serve as a convenience; PIN is always available ("Use PIN" fallback).
- **No Device Credential Bypass**: `allowDeviceCredential: false` is configured so device lockscreen PIN/patterns cannot bypass the app PIN.
- Handles user cancel, sensor lockout, or newly enrolled fingerprints gracefully by falling back to the app PIN.

---

## 6. Forgot PIN & Reset Behavior

There is no backdoor recovery. If the caregiver forgets their PIN:
1. The lock screen presents a "Forgot PIN" option.
2. The UI explains that reset permanently deletes all local records on this phone.
3. Explicit confirmation requires typing the word `RESET`.
4. `resetApp()` executes:
   - Wipes SQLite database (`db.wipeAll()`)
   - Cancels all pending local notifications (`notificationPort.cancelAll()`)
   - Clears onboarding state
   - Deletes the lock record (`storage.clearRecord()`)
   - Deactivates privacy screen protection
   - Returns caregiver to a fresh welcome screen
5. Caregivers may restore a previously exported encrypted backup afterwards.

---

## 7. Security Boundaries & Limitations

1. **Not Additional Storage Encryption**: SQLite is already encrypted at rest via SQLCipher with keys in the Android Keystore. The app lock is an interface gate designed to prevent casual shoulder-surfing or snooping on shared phones.
2. **Physical / Rooted Device Access**: A user with root access or forensic developer tools can inspect app files or memory.
3. **Recent-Apps & Screenshot Protection**: Managed via `@capacitor/privacy-screen` (`FLAG_SECURE` on Android). While enabled, task switchers show a blank screen and screenshots are blocked.
4. **Clock Manipulation**: Moving device clock backwards preserves lockouts, but advancing device clock forward past a lockout expiration allows earlier re-attempts.

---

## 8. Unreviewed Engineering Defaults

The following constants in `src/lib/lock/config.ts` are engineering defaults requiring stakeholder review:

| Constant | Value | Purpose |
| :--- | :--- | :--- |
| `LOCK_PBKDF2_ITERATIONS` | `100_000` | Cryptographic iteration work factor |
| `LOCK_AFTER_BACKGROUND_SECONDS` | `30` | Default inactivity background delay before auto-lock |
| `LOCK_SUSPENSION_SAFETY_TIMEOUT_MS` | `60_000` (1 min) | Maximum timeout before automatic expiration of flow suspension |

---

## 9. Manual Verification Checklist

- [ ] **a. Cold Start & Background Delay**: Set a PIN, force-stop and reopen: app starts locked. Send app to background for $< 30$s: stays unlocked. Background for $> 30$s: locks upon resume.
- [ ] **b. Fingerprint & Fallback**: Enable fingerprint lock; unlocks via biometric sensor. Tap "Use PIN" or cancel prompt: falls back cleanly to PIN keypad. Enroll a new finger in Android Settings: app handles change safely without crashing.
- [ ] **c. Throttling Lockout**: Enter 5 wrong PINs: lockout timer appears (30s) and survives app force-stop. Keypad re-enables only after countdown ends.
- [ ] **d. No Lock Mid-Flow**: Trigger backup export, restore file picker, calendar export, and notification permission requests: none lock the app while returning from system activities.
- [ ] **e. Notification Tap Routing**: Tap a scheduled reminder notification: lock screen is displayed first; navigating to the intended screen occurs only after successful unlock.
- [ ] **f. Recent Apps & Screenshot**: While locked/enabled, Android multitasking recent-apps view displays a blank window and screenshots are blocked by the OS (`FLAG_SECURE`).
- [ ] **g. Forgot PIN & Restore**: On lock screen, select "Forgot PIN", confirm with `RESET`: all data and the lock record are deleted, fresh onboarding appears. Restore a backup: restoring succeeds and does not corrupt or restore obsolete lock keys.
- [ ] **h. Generic Lock Notifications**: Reminders fire on time even while app is locked; notification titles and previews contain generic text without revealing sensitive health details.
