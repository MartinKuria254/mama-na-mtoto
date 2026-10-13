import type { SettingsRepository } from "../db/repositories/settings";

export const REMINDERS_ENABLED_KEY = "reminders_enabled";
export const SHOW_CHILD_NAME_KEY = "show_child_name_in_notifications";
export const REMINDER_LANGUAGE_KEY = "language";
export const BATTERY_GUIDANCE_SEEN_KEY = "battery_guidance_seen";
export const LAST_REMINDER_SYNC_AT_KEY = "last_reminder_sync_at";

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const DEFAULT_REMINDERS_ENABLED = true;
// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const DEFAULT_SHOW_CHILD_NAME = false;
// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const DEFAULT_REMINDER_LANGUAGE = "en" as const;
// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const DEFAULT_BATTERY_GUIDANCE_SEEN = false;

export interface ReminderSettings {
  remindersEnabled: boolean;
  showChildName: boolean;
  language: "en" | "sw";
  batteryGuidanceSeen: boolean;
}

export async function readReminderSettings(
  repository: SettingsRepository
): Promise<ReminderSettings> {
  const [enabled, showName, language, legacyLanguage, batterySeen] = await Promise.all([
    repository.get(REMINDERS_ENABLED_KEY),
    repository.get(SHOW_CHILD_NAME_KEY),
    repository.get(REMINDER_LANGUAGE_KEY),
    repository.get("app_language"),
    repository.get(BATTERY_GUIDANCE_SEEN_KEY),
  ]);

  const savedLanguage = language ?? legacyLanguage;
  return {
    remindersEnabled: enabled === null ? DEFAULT_REMINDERS_ENABLED : enabled === "true",
    showChildName: showName === null ? DEFAULT_SHOW_CHILD_NAME : showName === "true",
    language: savedLanguage === "sw" ? "sw" : DEFAULT_REMINDER_LANGUAGE,
    batteryGuidanceSeen:
      batterySeen === null ? DEFAULT_BATTERY_GUIDANCE_SEEN : batterySeen === "true",
  };
}

export async function setReminderLanguage(
  repository: SettingsRepository,
  language: "en" | "sw"
): Promise<void> {
  await repository.set(REMINDER_LANGUAGE_KEY, language);
  await repository.set("app_language", language);
}

export async function setRemindersEnabled(
  repository: SettingsRepository,
  enabled: boolean
): Promise<void> {
  await repository.set(REMINDERS_ENABLED_KEY, String(enabled));
}

export async function setShowChildName(
  repository: SettingsRepository,
  enabled: boolean
): Promise<void> {
  await repository.set(SHOW_CHILD_NAME_KEY, String(enabled));
}

export async function setBatteryGuidanceSeen(
  repository: SettingsRepository,
  seen: boolean
): Promise<void> {
  await repository.set(BATTERY_GUIDANCE_SEEN_KEY, String(seen));
}

export async function getLastReminderSyncAt(
  repository: SettingsRepository
): Promise<string | null> {
  return repository.get(LAST_REMINDER_SYNC_AT_KEY);
}

export async function setLastReminderSyncAt(
  repository: SettingsRepository,
  timestamp: string
): Promise<void> {
  await repository.set(LAST_REMINDER_SYNC_AT_KEY, timestamp);
}