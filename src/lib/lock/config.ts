/**
 * App Lock Configuration & Defaults.
 *
 * Screen-lock to prevent casual access on shared phones.
 */

export const LOCK_RECORD_VERSION = 1;
export const LOCK_MIN_PIN_LENGTH = 4;
export const LOCK_MAX_PIN_LENGTH = 6;
export const LOCK_SALT_BYTES = 16;

// UNREVIEWED ENGINEERING DEFAULT: targeted for < 1s on standard mobile devices.
export const LOCK_PBKDF2_ITERATIONS = 100_000;

// UNREVIEWED ENGINEERING DEFAULT: default background delay before auto-locking (seconds).
export const LOCK_AFTER_BACKGROUND_SECONDS = 30;

// UNREVIEWED ENGINEERING DEFAULT: safety timeout (ms) for temporary lock suspension.
export const LOCK_SUSPENSION_SAFETY_TIMEOUT_MS = 60_000;

// Throttling lockout escalation: 5 consecutive wrong PINs trigger 30s lockout,
// escalating to 1 min, 5 min, 15 min, and 1 hour for further failures.
export const LOCK_ATTEMPT_THROTTLE_STEPS: readonly { attempts: number; lockoutSeconds: number }[] = [
  { attempts: 5, lockoutSeconds: 30 },
  { attempts: 6, lockoutSeconds: 60 },
  { attempts: 7, lockoutSeconds: 300 },
  { attempts: 8, lockoutSeconds: 900 },
  { attempts: 9, lockoutSeconds: 3600 },
] as const;

export const LOCK_STORAGE_FILENAME = ".app_lock.json";
export const LOCK_MIRROR_SETTING_KEY = "lock_enabled";
export const LOCK_AUTO_DELAY_SETTING_KEY = "lock_auto_delay_seconds";
export const LOCK_RESET_CONFIRMATION_WORD = "RESET";
