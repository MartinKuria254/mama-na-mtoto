"use client";

import React, { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAppLock } from "@/lib/lock/context";
import { LockScreen } from "./LockScreen";

let pendingRouteAfterUnlock: string | null = null;

export function setPendingUnlockRoute(route: string): void {
  pendingRouteAfterUnlock = route;
}

export function getPendingUnlockRoute(): string | null {
  return pendingRouteAfterUnlock;
}

export function clearPendingUnlockRoute(): void {
  pendingRouteAfterUnlock = null;
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const { isLocked, isEnabled } = useAppLock();
  const router = useRouter();
  const wasLocked = useRef(isLocked);

  useEffect(() => {
    // When transitioning from locked to unlocked, process any pending route
    if (wasLocked.current && !isLocked && pendingRouteAfterUnlock) {
      const target = pendingRouteAfterUnlock;
      pendingRouteAfterUnlock = null;
      router.push(target);
    }
    wasLocked.current = isLocked;
  }, [isLocked, router]);

  // If locked, render LockScreen ONLY.
  // NO app content is rendered in the DOM while locked.
  if (isEnabled && isLocked) {
    return <LockScreen />;
  }

  return <>{children}</>;
}
