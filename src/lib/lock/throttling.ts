/**
 * Attempt Throttling and Lockout Logic.
 *
 * Persisted across app restarts and force-stops.
 * Escalation ladder:
 * - 1 to 4 failed attempts: 0s lockout
 * - 5 failed attempts: 30s
 * - 6 failed attempts: 60s (1 min)
 * - 7 failed attempts: 300s (5 min)
 * - 8 failed attempts: 900s (15 min)
 * - 9+ failed attempts: 3600s (1 h) for every further round
 *
 * Rules:
 * - Counter resets to 0 on success.
 * - If device clock moves backwards, lockout remains in force.
 * - Never wipes data automatically.
 */

import { LOCK_ATTEMPT_THROTTLE_STEPS } from "./config";
import type { LockRecord } from "./types";

/**
 * Returns the lockout duration in seconds for a given number of consecutive failed attempts.
 */
export function getLockoutDurationSeconds(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  for (let i = LOCK_ATTEMPT_THROTTLE_STEPS.length - 1; i >= 0; i--) {
    if (failedAttempts >= LOCK_ATTEMPT_THROTTLE_STEPS[i].attempts) {
      return LOCK_ATTEMPT_THROTTLE_STEPS[i].lockoutSeconds;
    }
  }
  return 3600;
}

export interface LockoutCheckResult {
  isLockedOut: boolean;
  remainingSeconds: number;
}

/**
 * Checks whether a lock record is currently under lockout.
 * Handles device clock moving backwards gracefully so lockouts are not shortened.
 */
export function checkLockout(
  record: Pick<LockRecord, "locked_until" | "failed_attempts">,
  now = new Date(),
  lastObservedTime?: Date
): LockoutCheckResult {
  if (!record.locked_until) {
    return { isLockedOut: false, remainingSeconds: 0 };
  }

  const targetTime = new Date(record.locked_until).getTime();
  if (isNaN(targetTime)) {
    return { isLockedOut: false, remainingSeconds: 0 };
  }

  const nowTime = now.getTime();

  // If clock moved backwards relative to last observed time,
  // do not shorten the lockout.
  if (lastObservedTime && nowTime < lastObservedTime.getTime()) {
    const diffFromTarget = Math.max(0, Math.ceil((targetTime - nowTime) / 1000));
    const stepDuration = getLockoutDurationSeconds(record.failed_attempts);
    const safeRemaining = Math.max(diffFromTarget, stepDuration);
    return { isLockedOut: true, remainingSeconds: safeRemaining };
  }

  if (nowTime < targetTime) {
    const remainingSeconds = Math.max(1, Math.ceil((targetTime - nowTime) / 1000));
    return { isLockedOut: true, remainingSeconds };
  }

  return { isLockedOut: false, remainingSeconds: 0 };
}

/**
 * Returns an updated LockRecord after a failed attempt.
 */
export function registerFailedAttempt(
  record: LockRecord,
  now = new Date(),
  lastObservedTime?: Date
): LockRecord {
  // If already locked out and clock moved backwards, keep existing lockout
  const currentCheck = checkLockout(record, now, lastObservedTime);
  const nextFailedAttempts = record.failed_attempts + 1;
  const lockoutSeconds = getLockoutDurationSeconds(nextFailedAttempts);

  let nextLockedUntil: string | null = null;
  if (lockoutSeconds > 0) {
    const targetMs = now.getTime() + lockoutSeconds * 1000;
    // If existing locked_until is further in the future, don't shorten it
    if (currentCheck.isLockedOut && record.locked_until) {
      const existingMs = new Date(record.locked_until).getTime();
      nextLockedUntil = new Date(Math.max(targetMs, existingMs)).toISOString();
    } else {
      nextLockedUntil = new Date(targetMs).toISOString();
    }
  }

  return {
    ...record,
    failed_attempts: nextFailedAttempts,
    locked_until: nextLockedUntil,
  };
}

/**
 * Returns an updated LockRecord after a successful authentication.
 * Resets failed attempts and clears lockout.
 */
export function registerSuccessfulAttempt(record: LockRecord): LockRecord {
  return {
    ...record,
    failed_attempts: 0,
    locked_until: null,
  };
}
