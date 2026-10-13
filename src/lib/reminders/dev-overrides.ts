import type { NotifyTime } from "./planner";

const DEV_TOOLS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

let notifyTimeOverride: NotifyTime | undefined;
let nextReminderAtOverride: { date: string; time: NotifyTime } | undefined;

function validTime(time: NotifyTime): boolean {
  return time.hour >= 0 && time.hour <= 23 && time.minute >= 0 && time.minute <= 59;
}

export function setDevNotifyTimeOverride(time: NotifyTime): boolean {
  if (!DEV_TOOLS_ENABLED || !validTime(time)) return false;
  notifyTimeOverride = { ...time };
  return true;
}

export function setDevNextReminderAt(date: string, time: NotifyTime): boolean {
  if (!DEV_TOOLS_ENABLED || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !validTime(time)) {
    return false;
  }
  nextReminderAtOverride = { date, time: { ...time } };
  return true;
}

export function getDevReminderOverrides(): {
  notifyTime?: NotifyTime;
  nextReminderAt?: { date: string; time: NotifyTime };
} | undefined {
  if (!DEV_TOOLS_ENABLED) return undefined;
  return {
    notifyTime: notifyTimeOverride ? { ...notifyTimeOverride } : undefined,
    nextReminderAt: nextReminderAtOverride
      ? { date: nextReminderAtOverride.date, time: { ...nextReminderAtOverride.time } }
      : undefined,
  };
}

export function clearDevNotifyTimeOverride(): void {
  if (!DEV_TOOLS_ENABLED) return;
  notifyTimeOverride = undefined;
  nextReminderAtOverride = undefined;
}