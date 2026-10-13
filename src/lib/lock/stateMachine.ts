/**
 * Pure App Lock State Machine.
 *
 * States:
 * - "locked": App content is completely unmounted; LockScreen is shown.
 * - "unlocked": Normal app execution.
 * - "locking_suspended": App is active or paused for an intentional flow (share sheet,
 *   file picker, biometric prompt, permission dialog) and MUST NOT auto-lock on return.
 *
 * Rules:
 * - Cold start with lock enabled: "locked".
 * - If record is corrupted while lock is enabled: fail closed ("locked" with isCorrupted = true).
 * - Auto-lock on resume if background duration >= autoLockDelaySeconds.
 * - Suspension prevents locking and automatically expires by safety timeout.
 */

import { LOCK_SUSPENSION_SAFETY_TIMEOUT_MS } from "./config";
import type { LockState } from "./types";

export interface LockStateSnapshot {
  state: LockState;
  isLockEnabled: boolean;
  isCorrupted: boolean;
  pausedAtTimestamp: number | null;
  suspendedUntilTimestamp: number | null;
  suspensionToken: string | null;
}

export class LockStateMachine {
  private current: LockStateSnapshot;

  constructor(initial?: Partial<LockStateSnapshot>) {
    this.current = {
      state: initial?.state ?? "locked",
      isLockEnabled: initial?.isLockEnabled ?? false,
      isCorrupted: initial?.isCorrupted ?? false,
      pausedAtTimestamp: initial?.pausedAtTimestamp ?? null,
      suspendedUntilTimestamp: initial?.suspendedUntilTimestamp ?? null,
      suspensionToken: initial?.suspensionToken ?? null,
    };
  }

  get snapshot(): Readonly<LockStateSnapshot> {
    return { ...this.current };
  }

  /**
   * Initializes state machine from storage check.
   */
  init(params: { isLockEnabled: boolean; isCorrupted?: boolean }): void {
    const isCorrupted = Boolean(params.isCorrupted);
    const isLockEnabled = Boolean(params.isLockEnabled || isCorrupted);

    this.current.isLockEnabled = isLockEnabled;
    this.current.isCorrupted = isCorrupted;
    this.current.pausedAtTimestamp = null;
    this.current.suspendedUntilTimestamp = null;
    this.current.suspensionToken = null;

    if (isCorrupted) {
      // Fail closed
      this.current.state = "locked";
    } else if (isLockEnabled) {
      // Cold start with lock enabled is locked
      this.current.state = "locked";
    } else {
      this.current.state = "unlocked";
    }
  }

  unlock(): boolean {
    if (this.current.isCorrupted) {
      // Cannot unlock if record is corrupted
      return false;
    }
    this.current.state = "unlocked";
    return true;
  }

  lockManual(): void {
    if (this.current.isLockEnabled) {
      this.current.state = "locked";
      this.current.suspensionToken = null;
      this.current.suspendedUntilTimestamp = null;
    }
  }

  onPause(timestamp: number): void {
    this.current.pausedAtTimestamp = timestamp;
  }

  onResume(timestamp: number, delaySeconds: number): void {
    if (!this.current.isLockEnabled) {
      this.current.state = "unlocked";
      this.current.pausedAtTimestamp = null;
      return;
    }

    if (this.current.isCorrupted) {
      this.current.state = "locked";
      this.current.pausedAtTimestamp = null;
      return;
    }

    // Check if locking is suspended
    if (this.current.state === "locking_suspended") {
      const isExpired =
        this.current.suspendedUntilTimestamp !== null &&
        timestamp > this.current.suspendedUntilTimestamp;

      if (!isExpired) {
        // Still suspended; do NOT lock!
        this.current.pausedAtTimestamp = null;
        return;
      }

      // Suspension expired by safety timeout; clear it
      this.current.suspensionToken = null;
      this.current.suspendedUntilTimestamp = null;
    }

    // Normal check against background delay
    if (this.current.pausedAtTimestamp !== null) {
      const elapsedSeconds = Math.max(0, (timestamp - this.current.pausedAtTimestamp) / 1000);
      if (elapsedSeconds >= delaySeconds) {
        this.current.state = "locked";
      } else if (this.current.state !== "locked") {
        this.current.state = "unlocked";
      }
    }

    this.current.pausedAtTimestamp = null;
  }

  suspendLocking(token: string, timestamp: number, timeoutMs = LOCK_SUSPENSION_SAFETY_TIMEOUT_MS): void {
    this.current.suspensionToken = token;
    this.current.suspendedUntilTimestamp = timestamp + timeoutMs;
    if (this.current.state === "unlocked") {
      this.current.state = "locking_suspended";
    }
  }

  resumeLocking(token: string): void {
    if (this.current.suspensionToken === token) {
      this.current.suspensionToken = null;
      this.current.suspendedUntilTimestamp = null;
      if (this.current.state === "locking_suspended") {
        this.current.state = "unlocked";
      }
    }
  }
}
