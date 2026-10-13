"use client";

import { useSyncExternalStore } from "react";
import {
  getReminderStatusSnapshot,
  subscribeReminderStatus,
} from "./coordinator";

export function useReminderStatus() {
  return useSyncExternalStore(
    subscribeReminderStatus,
    getReminderStatusSnapshot,
    getReminderStatusSnapshot
  );
}