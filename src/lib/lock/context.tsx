"use client";

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { useRepositories } from "../db/context";
import {
  getActiveLockManager,
  LockManager,
  type LockManagerSnapshot,
  type UnlockResult,
} from "./service";
import { LOCK_AFTER_BACKGROUND_SECONDS } from "./config";
import { checkLockout, type LockoutCheckResult } from "./throttling";
import type { AutoLockDelay, LockRecord } from "./types";

const SERVER_SNAPSHOT: LockManagerSnapshot = {
  state: "unlocked",
  isLocked: false,
  isEnabled: false,
  isCorrupted: false,
  record: null,
  autoLockDelay: LOCK_AFTER_BACKGROUND_SECONDS as AutoLockDelay,
};

export interface AppLockContextValue {
  isLocked: boolean;
  isEnabled: boolean;
  isCorrupted: boolean;
  isSuspended: boolean;
  record: LockRecord | null;
  autoLockDelay: AutoLockDelay;
  unlockWithPin: (pin: string) => Promise<UnlockResult>;
  unlockWithBiometrics: () => Promise<boolean>;
  setPin: (pin: string, enableBiometrics?: boolean) => Promise<void>;
  changePin: (currentPin: string, newPin: string) => Promise<void>;
  disableLock: (pinOrBiometricConfirmed: boolean) => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setAutoLockDelay: (delay: AutoLockDelay) => Promise<void>;
  resetApp: () => Promise<void>;
  getLockoutStatus: () => LockoutCheckResult;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

export function AppLockProvider({
  children,
  manager = getActiveLockManager(),
}: {
  children: React.ReactNode;
  manager?: LockManager;
}) {
  const { repositories, status } = useRepositories();

  // Sync state with LockManager
  const stateSnapshot = useSyncExternalStore(
    (onStoreChange) => manager.subscribe(onStoreChange),
    () => manager.getSnapshot(),
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    if (status === "ready" && repositories) {
      void manager.initialize(repositories);
    } else {
      void manager.initialize();
    }
  }, [manager, repositories, status]);

  const value: AppLockContextValue = {
    isLocked: stateSnapshot.isLocked,
    isEnabled: stateSnapshot.isEnabled,
    isCorrupted: stateSnapshot.isCorrupted,
    isSuspended: stateSnapshot.state === "locking_suspended",
    record: stateSnapshot.record,
    autoLockDelay: stateSnapshot.autoLockDelay,
    unlockWithPin: (pin: string) => manager.unlockWithPin(pin),
    unlockWithBiometrics: () => manager.unlockWithBiometrics(),
    setPin: (pin: string, enableBio?: boolean) => manager.setPin(pin, enableBio),
    changePin: (current: string, next: string) => manager.changePin(current, next),
    disableLock: (confirmed: boolean) => manager.disableLock(confirmed),
    setBiometricEnabled: (enabled: boolean) => manager.setBiometricEnabled(enabled),
    setAutoLockDelay: (delay: AutoLockDelay) => manager.setAutoLockDelay(delay),
    resetApp: () => manager.resetApp(),
    getLockoutStatus: () => {
      if (!stateSnapshot.record) return { isLockedOut: false, remainingSeconds: 0 };
      return checkLockout(stateSnapshot.record);
    },
  };

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

export function useAppLock(): AppLockContextValue {
  const context = useContext(AppLockContext);
  if (!context) {
    throw new Error("useAppLock must be used within an AppLockProvider");
  }
  return context;
}
