/**
 * Lock Manager & Operations Service.
 *
 * Coordinates storage, state machine, crypto, settings mirroring, and suspension.
 */

import { Capacitor } from "@capacitor/core";
import type { Database } from "../db/repositories";
import { resetOnboarding } from "../onboarding/store";
import {
  LOCK_AFTER_BACKGROUND_SECONDS,
  LOCK_AUTO_DELAY_SETTING_KEY,
  LOCK_MIRROR_SETTING_KEY,
  LOCK_PBKDF2_ITERATIONS,
  LOCK_RECORD_VERSION,
  LOCK_SUSPENSION_SAFETY_TIMEOUT_MS,
} from "./config";
import { bytesToHex, generateSalt, hashPin, validatePinRules, verifyPin } from "./crypto";
import { promptBiometricUnlock } from "./biometrics";
import { checkLockout, registerFailedAttempt, registerSuccessfulAttempt } from "./throttling";
import { CorruptedLockRecordError, getLockStorage } from "./storage";
import { LockStateMachine } from "./stateMachine";
import type { AutoLockDelay, LockRecord, LockState, LockStorage } from "./types";

export interface UnlockResult {
  success: boolean;
  isLockedOut?: boolean;
  remainingSeconds?: number;
  errorMessage?: string;
}

async function syncPrivacyScreen(enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { PrivacyScreen } = await import("@capacitor/privacy-screen");
    if (enabled) {
      await PrivacyScreen.enable();
    } else {
      await PrivacyScreen.disable();
    }
  } catch {
    // Best-effort in non-native or unsupported environments
  }
}

export interface LockManagerSnapshot {
  state: LockState;
  isLocked: boolean;
  isEnabled: boolean;
  isCorrupted: boolean;
  record: LockRecord | null;
  autoLockDelay: AutoLockDelay;
}

export class LockManager {
  private readonly storage: LockStorage;
  private readonly stateMachine: LockStateMachine;
  private database: Database | null = null;
  private cachedRecord: LockRecord | null = null;
  private autoLockDelaySeconds: AutoLockDelay = LOCK_AFTER_BACKGROUND_SECONDS as AutoLockDelay;
  private lastObservedClock: Date = new Date();
  private listeners: Set<() => void> = new Set();
  private lifecycleUnsubscribe: (() => void) | null = null;
  private currentSnapshot: LockManagerSnapshot;

  constructor(storage?: LockStorage) {
    this.storage = storage ?? getLockStorage();
    this.stateMachine = new LockStateMachine();
    this.currentSnapshot = this.computeSnapshot();
  }

  private computeSnapshot(): LockManagerSnapshot {
    return {
      state: this.stateMachine.snapshot.state,
      isLocked: this.stateMachine.snapshot.state === "locked",
      isEnabled: this.stateMachine.snapshot.isLockEnabled,
      isCorrupted: this.stateMachine.snapshot.isCorrupted,
      record: this.cachedRecord ? { ...this.cachedRecord } : null,
      autoLockDelay: this.autoLockDelaySeconds,
    };
  }

  getSnapshot(): LockManagerSnapshot {
    return this.currentSnapshot;
  }

  get state(): LockState {
    return this.stateMachine.snapshot.state;
  }

  get isLocked(): boolean {
    return this.stateMachine.snapshot.state === "locked";
  }

  get isEnabled(): boolean {
    return this.stateMachine.snapshot.isLockEnabled;
  }

  get isCorrupted(): boolean {
    return this.stateMachine.snapshot.isCorrupted;
  }

  get record(): LockRecord | null {
    return this.cachedRecord ? { ...this.cachedRecord } : null;
  }

  get autoLockDelay(): AutoLockDelay {
    return this.autoLockDelaySeconds;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.currentSnapshot = this.computeSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  setDatabase(database: Database | null): void {
    this.database = database;
  }

  /**
   * Initializes lock state from storage and mirrors with settings table.
   */
  async initialize(database?: Database): Promise<void> {
    if (database) this.database = database;
    this.lastObservedClock = new Date();

    try {
      const record = await this.storage.getRecord();
      this.cachedRecord = record;

      if (record) {
        this.stateMachine.init({ isLockEnabled: true, isCorrupted: false });
        void syncPrivacyScreen(true);
        if (this.database) {
          await this.database.settings.set(LOCK_MIRROR_SETTING_KEY, "true").catch(() => {});
          const savedDelay = await this.database.settings
            .get(LOCK_AUTO_DELAY_SETTING_KEY)
            .catch(() => null);
          if (savedDelay === "0" || savedDelay === "30" || savedDelay === "300") {
            this.autoLockDelaySeconds = Number(savedDelay) as AutoLockDelay;
          }
        }
      } else {
        this.stateMachine.init({ isLockEnabled: false, isCorrupted: false });
        void syncPrivacyScreen(false);
        if (this.database) {
          await this.database.settings.set(LOCK_MIRROR_SETTING_KEY, "false").catch(() => {});
        }
      }
    } catch (err: unknown) {
      if (err instanceof CorruptedLockRecordError) {
        // Fail closed
        this.cachedRecord = null;
        this.stateMachine.init({ isLockEnabled: true, isCorrupted: true });
        void syncPrivacyScreen(true);
        if (this.database) {
          await this.database.settings.set(LOCK_MIRROR_SETTING_KEY, "true").catch(() => {});
        }
      } else {
        throw err;
      }
    }

    this.setupLifecycleListeners();
    this.notify();
  }

  private setupLifecycleListeners(): void {
    if (this.lifecycleUnsubscribe) return;

    if (!Capacitor.isNativePlatform() && typeof document !== "undefined") {
      const onVisibilityChange = () => {
        const now = Date.now();
        if (document.visibilityState === "hidden") {
          this.stateMachine.onPause(now);
        } else if (document.visibilityState === "visible") {
          this.stateMachine.onResume(now, this.autoLockDelaySeconds);
          this.notify();
        }
      };

      document.addEventListener("visibilitychange", onVisibilityChange);
      this.lifecycleUnsubscribe = () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
      return;
    }

    if (Capacitor.isNativePlatform()) {
      let disposed = false;
      let pauseHandle: { remove: () => Promise<void> } | undefined;
      let resumeHandle: { remove: () => Promise<void> } | undefined;

      void import("@capacitor/app")
        .then(({ App }) => {
          if (disposed) return;
          return Promise.all([
            App.addListener("pause", () => {
              this.stateMachine.onPause(Date.now());
            }),
            App.addListener("resume", () => {
              this.stateMachine.onResume(Date.now(), this.autoLockDelaySeconds);
              this.notify();
            }),
          ]);
        })
        .then((handles) => {
          if (handles) {
            pauseHandle = handles[0];
            resumeHandle = handles[1];
          }
        })
        .catch(() => {});

      this.lifecycleUnsubscribe = () => {
        disposed = true;
        void pauseHandle?.remove();
        void resumeHandle?.remove();
      };
    }
  }

  destroy(): void {
    if (this.lifecycleUnsubscribe) {
      this.lifecycleUnsubscribe();
      this.lifecycleUnsubscribe = null;
    }
    this.listeners.clear();
  }

  lockManual(): void {
    this.stateMachine.lockManual();
    this.notify();
  }

  suspend(token: string): void {
    this.stateMachine.suspendLocking(token, Date.now(), LOCK_SUSPENSION_SAFETY_TIMEOUT_MS);
    if (this.isEnabled) {
      this.notify();
    }
  }

  resume(token: string): void {
    this.stateMachine.resumeLocking(token);
    if (this.isEnabled) {
      this.notify();
    }
  }

  async setAutoLockDelay(delay: AutoLockDelay): Promise<void> {
    this.autoLockDelaySeconds = delay;
    if (this.database) {
      await this.database.settings.set(LOCK_AUTO_DELAY_SETTING_KEY, String(delay)).catch(() => {});
    }
    this.notify();
  }

  async setPin(pin: string, enableBiometrics = false): Promise<void> {
    const validation = validatePinRules(pin);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const saltBytes = generateSalt();
    const pinHash = await hashPin(pin, saltBytes, LOCK_PBKDF2_ITERATIONS);

    const record: LockRecord = {
      version: LOCK_RECORD_VERSION,
      salt: bytesToHex(saltBytes),
      pin_hash: pinHash,
      iterations: LOCK_PBKDF2_ITERATIONS,
      failed_attempts: 0,
      locked_until: null,
      biometric_enabled: enableBiometrics,
    };

    await this.storage.setRecord(record);
    this.cachedRecord = record;
    this.stateMachine.init({ isLockEnabled: true, isCorrupted: false });
    this.stateMachine.unlock();
    void syncPrivacyScreen(true);

    if (this.database) {
      await this.database.settings.set(LOCK_MIRROR_SETTING_KEY, "true").catch(() => {});
    }

    this.notify();
  }

  async changePin(currentPin: string, newPin: string): Promise<void> {
    if (!this.cachedRecord) {
      throw new Error("Lock is not set.");
    }

    const verify = await this.unlockWithPin(currentPin);
    if (!verify.success) {
      throw new Error(verify.errorMessage ?? "Incorrect current PIN.");
    }

    await this.setPin(newPin, this.cachedRecord.biometric_enabled);
  }

  async setBiometricEnabled(enabled: boolean): Promise<void> {
    if (!this.cachedRecord) {
      throw new Error("Lock is not set.");
    }

    if (enabled) {
      // Require one successful biometric prompt at enable time to confirm it works
      const confirmed = await promptBiometricUnlock("Confirm fingerprint for app lock");
      if (!confirmed) {
        throw new Error("Biometric confirmation was cancelled or failed.");
      }
    }

    const updated: LockRecord = {
      ...this.cachedRecord,
      biometric_enabled: enabled,
    };

    await this.storage.setRecord(updated);
    this.cachedRecord = updated;
    this.notify();
  }

  async disableLock(pinOrBiometricConfirmed: boolean): Promise<void> {
    if (!pinOrBiometricConfirmed) {
      throw new Error("Authentication required to disable app lock.");
    }

    await this.storage.clearRecord();
    this.cachedRecord = null;
    this.stateMachine.init({ isLockEnabled: false, isCorrupted: false });
    void syncPrivacyScreen(false);

    if (this.database) {
      await this.database.settings.set(LOCK_MIRROR_SETTING_KEY, "false").catch(() => {});
    }

    this.notify();
  }

  async unlockWithPin(candidatePin: string): Promise<UnlockResult> {
    if (this.isCorrupted) {
      return { success: false, errorMessage: "Lock record is corrupted. App must be reset." };
    }

    if (!this.cachedRecord) {
      this.stateMachine.unlock();
      this.notify();
      return { success: true };
    }

    const now = new Date();
    // Check lockout first
    const lockout = checkLockout(this.cachedRecord, now, this.lastObservedClock);
    this.lastObservedClock = now;

    if (lockout.isLockedOut) {
      return {
        success: false,
        isLockedOut: true,
        remainingSeconds: lockout.remainingSeconds,
        errorMessage: `Too many wrong attempts. Try again in ${lockout.remainingSeconds}s.`,
      };
    }

    const isValid = await verifyPin(
      candidatePin,
      this.cachedRecord.salt,
      this.cachedRecord.pin_hash,
      this.cachedRecord.iterations
    );

    if (isValid) {
      const updated = registerSuccessfulAttempt(this.cachedRecord);
      this.cachedRecord = updated;
      await this.storage.setRecord(updated);
      this.stateMachine.unlock();
      this.notify();
      return { success: true };
    }

    // Wrong PIN
    const throttled = registerFailedAttempt(this.cachedRecord, now, this.lastObservedClock);
    this.cachedRecord = throttled;
    await this.storage.setRecord(throttled);

    const afterCheck = checkLockout(throttled, now, this.lastObservedClock);
    this.notify();

    return {
      success: false,
      isLockedOut: afterCheck.isLockedOut,
      remainingSeconds: afterCheck.remainingSeconds,
      errorMessage: afterCheck.isLockedOut
        ? `Too many wrong attempts. Try again in ${afterCheck.remainingSeconds}s.`
        : "Incorrect PIN.",
    };
  }

  async unlockWithBiometrics(): Promise<boolean> {
    if (this.isCorrupted || !this.cachedRecord || !this.cachedRecord.biometric_enabled) {
      return false;
    }

    const now = new Date();
    const lockout = checkLockout(this.cachedRecord, now, this.lastObservedClock);
    if (lockout.isLockedOut) {
      return false;
    }

    const success = await promptBiometricUnlock("Unlock Mama na Mtoto");
    if (success) {
      const updated = registerSuccessfulAttempt(this.cachedRecord);
      this.cachedRecord = updated;
      await this.storage.setRecord(updated);
      this.stateMachine.unlock();
      this.notify();
      return true;
    }

    return false;
  }

  /**
   * Permanently wipes all data on the phone, cancels reminders,
   * clears the lock record, and returns to a fresh onboarding state.
   */
  async resetApp(database?: Database): Promise<void> {
    const db = database ?? this.database;
    if (db) {
      await db.wipeAll().catch(() => {});
      await db.settings.set(LOCK_MIRROR_SETTING_KEY, "false").catch(() => {});
    }

    const { notificationPort } = await import("../reminders/scheduler");
    await notificationPort.cancelAll().catch(() => {});
    resetOnboarding();
    await this.storage.clearRecord();

    this.cachedRecord = null;
    this.stateMachine.init({ isLockEnabled: false, isCorrupted: false });
    void syncPrivacyScreen(false);
    this.notify();
  }
}

let activeLockManager: LockManager | null = null;

export function getActiveLockManager(): LockManager {
  if (!activeLockManager) {
    activeLockManager = new LockManager();
  }
  return activeLockManager;
}

export function setActiveLockManager(manager: LockManager | null): void {
  activeLockManager = manager;
}

/**
 * Suspends locking for the duration of an asynchronous or synchronous operation
 * (such as system share sheet, file picker, or permission prompt).
 */
export async function withLockSuspended<T>(fn: () => Promise<T> | T): Promise<T> {
  const manager = getActiveLockManager();
  const token = Math.random().toString(36).slice(2);
  manager.suspend(token);
  try {
    return await fn();
  } finally {
    manager.resume(token);
  }
}
