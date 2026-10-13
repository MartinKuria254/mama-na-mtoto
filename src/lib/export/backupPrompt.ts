import type { SettingsRepository } from "../db/repositories/settings";

// UNREVIEWED ENGINEERING DEFAULT: needs product review.
export const BACKUP_PROMPT_AFTER_DAYS = 30;
// UNREVIEWED ENGINEERING DEFAULT: needs product review.
export const BACKUP_PROMPT_SNOOZE_DAYS = 7;
// UNREVIEWED ENGINEERING DEFAULT: needs product review.
const INITIAL_BACKUP_PROMPT_AFTER_DAYS = 7;

export interface BackupPromptSettings {
  last_backup_at?: string | null;
  backup_prompt_snoozed_until?: string | null;
  first_data_created_at?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function shouldPromptBackup(
  now: Date,
  settings: BackupPromptSettings,
  hasData: boolean
): boolean {
  if (!hasData || !Number.isFinite(now.getTime())) return false;
  const snoozedUntil = settings.backup_prompt_snoozed_until
    ? Date.parse(settings.backup_prompt_snoozed_until)
    : NaN;
  if (Number.isFinite(snoozedUntil) && now.getTime() < snoozedUntil) return false;

  const lastBackup = settings.last_backup_at ? Date.parse(settings.last_backup_at) : NaN;
  if (Number.isFinite(lastBackup)) {
    return now.getTime() - lastBackup > BACKUP_PROMPT_AFTER_DAYS * DAY_MS;
  }

  const firstData = settings.first_data_created_at ? Date.parse(settings.first_data_created_at) : NaN;
  return Number.isFinite(firstData) && now.getTime() - firstData > INITIAL_BACKUP_PROMPT_AFTER_DAYS * DAY_MS;
}

export async function readBackupPromptSettings(
  settings: SettingsRepository,
  firstDataCreatedAt: string | null
): Promise<BackupPromptSettings> {
  const [lastBackup, snoozedUntil] = await Promise.all([
    settings.get("last_backup_at"),
    settings.get("backup_prompt_snoozed_until"),
  ]);
  return {
    last_backup_at: lastBackup,
    backup_prompt_snoozed_until: snoozedUntil,
    first_data_created_at: firstDataCreatedAt,
  };
}

export async function snoozeBackupPrompt(
  settings: SettingsRepository,
  now = new Date()
): Promise<void> {
  const until = new Date(now.getTime() + BACKUP_PROMPT_SNOOZE_DAYS * DAY_MS);
  await settings.set("backup_prompt_snoozed_until", until.toISOString());
}

export async function getLastBackupAt(settings: SettingsRepository): Promise<string | null> {
  return settings.get("last_backup_at");
}

export async function recordBackupHandedToShareSheet(
  settings: SettingsRepository,
  timestamp: string
): Promise<void> {
  await settings.set("last_backup_at", timestamp);
}