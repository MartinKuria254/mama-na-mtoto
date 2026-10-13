"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { useRepositories } from "@/lib/db/context";
import {
  ReminderCoordinator,
  setActiveReminderCoordinator,
} from "@/lib/reminders/coordinator";
import { createReminderLifecycleSource, routeForNotification } from "@/lib/reminders/lifecycle";
import { notificationPort } from "@/lib/reminders/scheduler";
import { removeCalendarExport } from "@/lib/reminders/exportCalendar";
import { cleanupBackupTempFiles } from "@/lib/export/backup";

export function ReminderLifecycle() {
  const { status, repositories } = useRepositories();
  const router = useRouter();

  useEffect(() => {
    if (status !== "ready" || !repositories) return;

    const coordinator = new ReminderCoordinator({
      database: repositories,
      notificationPort,
      lifecycleSource: createReminderLifecycleSource(),
      getPlatform: () => {
        const platform = Capacitor.getPlatform();
        return platform === "android" ? "android" : platform === "ios" ? "ios" : "web";
      },
    });
    setActiveReminderCoordinator(coordinator);
    coordinator.start();
    void removeCalendarExport();
    void cleanupBackupTempFiles();

    let disposed = false;
    let actionHandle: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) {
      void import("@capacitor/local-notifications")
        .then(({ LocalNotifications }) =>
          LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
            routeForNotification(action.notification.extra, (path) => {
              void import("@/lib/lock/service").then(({ getActiveLockManager }) => {
                void import("@/components/lock/LockGate").then(({ setPendingUnlockRoute }) => {
                  const manager = getActiveLockManager();
                  if (manager.isLocked && manager.isEnabled) {
                    setPendingUnlockRoute(path);
                  } else {
                    router.push(path);
                  }
                });
              });
            });
          })
        )
        .then((handle) => {
          if (disposed) void handle.remove();
          else actionHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      void actionHandle?.remove();
      coordinator.stop();
      setActiveReminderCoordinator(null);
    };
  }, [repositories, router, status]);

  return null;
}