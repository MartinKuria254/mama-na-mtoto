import { Capacitor } from "@capacitor/core";
import packageJson from "../../../package.json";
import type { Database, ImportSnapshot } from "../db/repositories";
import type { Child, Immunization, IndicatorResult, Visit, MilestoneObservation, MilestoneCheckpointFlag } from "../db/schema";
import { MIGRATIONS } from "../db/migrations";
import { recordBackupHandedToShareSheet } from "./backupPrompt";
import { localDateString } from "../db/repositories/milestones";

export const BACKUP_FORMAT = "mama-na-mtoto-backup";
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_MAX_BYTES = 20 * 1024 * 1024;
// UNREVIEWED ENGINEERING DEFAULT: needs review against low-end device timing.
export const BACKUP_PBKDF2_ITERATIONS = 600_000;
export const BACKUP_MIN_PASSWORD_LENGTH = 8;
export const BACKUP_FILENAME_PREFIX = "mama-na-mtoto-backup-";
export const CURRENT_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].id;

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();
const BACKUP_SETTINGS = new Set([
  "language",
  "show_child_name_in_notifications",
  "reminders_enabled",
]);

export interface BackupData {
  children: Child[];
  visits: Visit[];
  indicator_results: IndicatorResult[];
  immunizations: Immunization[];
  milestone_observations: MilestoneObservation[];
  milestone_checkpoints: MilestoneCheckpointFlag[];
  settings: Record<string, string>;
}

interface BackupHeader {
  format: typeof BACKUP_FORMAT;
  format_version: number;
  schema_version: number;
  app_version: string;
  created_at: string;
  encrypted: boolean;
}

export type BackupErrorCode =
  | "FILE_TOO_LARGE"
  | "INVALID_FILE"
  | "UNSUPPORTED_FORMAT"
  | "NEWER_FORMAT"
  | "NEWER_SCHEMA"
  | "PASSWORD_REQUIRED"
  | "PASSWORD_TOO_SHORT"
  | "WRONG_PASSWORD_OR_DAMAGED"
  | "INVALID_CONTENT"
  | "EXPORT_FAILED";

export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode, message: string) {
    super(message);
    this.name = "BackupError";
  }
}

function invalidContent(): never {
  throw new BackupError("INVALID_CONTENT", "The backup contains invalid or inconsistent health records.");
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function checksum(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", ENCODER.encode(value))));
}

async function deriveAesKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", ENCODER.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: BACKUP_PBKDF2_ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function makeHeader(createdAt: string): BackupHeader {
  return {
    format: BACKUP_FORMAT,
    format_version: BACKUP_FORMAT_VERSION,
    schema_version: CURRENT_SCHEMA_VERSION,
    app_version: packageJson.version,
    created_at: createdAt,
    encrypted: false,
  };
}

function encryptionAad(header: BackupHeader, salt: string, iv: string): Uint8Array<ArrayBuffer> {
  return ENCODER.encode(JSON.stringify({
    ...header,
    encrypted: true,
    kdf: "PBKDF2-HMAC-SHA256",
    iterations: BACKUP_PBKDF2_ITERATIONS,
    cipher: "AES-256-GCM",
    salt,
    iv,
  }));
}

export async function collectBackupData(database: Database): Promise<BackupData> {
  const snapshot = await database.getSnapshot();
  const allSettings = Object.fromEntries(snapshot.settings.map(({ key, value }) => [key, value]));
  const settings: Record<string, string> = {};
  const language = allSettings.language ?? allSettings.app_language;
  if (language === "en" || language === "sw") settings.language = language;
  for (const key of ["show_child_name_in_notifications", "reminders_enabled"] as const) {
    const value = allSettings[key];
    if (value === "true" || value === "false") settings[key] = value;
  }
  return {
    children: snapshot.children.map((child) => ({
      ...child,
      birth_length_cm: child.birth_length_cm ?? null,
      birth_head_circumference_cm: child.birth_head_circumference_cm ?? null,
    })),
    visits: snapshot.visits.map((visit) => ({
      ...visit,
      weight_kg: visit.weight_kg ?? null,
      length_height_cm: visit.length_height_cm ?? null,
      head_circumference_cm: visit.head_circumference_cm ?? null,
      muac_cm: visit.muac_cm ?? null,
      clinical_notes: visit.clinical_notes ?? null,
    })),
    indicator_results: snapshot.indicatorResults.map((result) => ({
      ...result,
      z_score: result.z_score ?? null,
    })),
    immunizations: snapshot.immunizations.map((record) => ({
      ...record,
      batch_number: record.batch_number ?? null,
      facility_name: record.facility_name ?? null,
      notes: record.notes ?? null,
    })),
    milestone_observations: snapshot.milestoneObservations,
    milestone_checkpoints: snapshot.milestoneCheckpoints,
    settings,
  };
}

export async function createBackupText(
  data: BackupData,
  password?: string,
  createdAt = new Date().toISOString()
): Promise<string> {
  if (!validTimestamp(createdAt)) throw new BackupError("INVALID_CONTENT", "Invalid backup creation time.");
  const header = makeHeader(createdAt);
  const dataText = JSON.stringify(data);
  if (password === undefined) {
    const text = JSON.stringify({ ...header, data, checksum: await checksum(dataText) });
    if (ENCODER.encode(text).byteLength > BACKUP_MAX_BYTES) {
      throw new BackupError("FILE_TOO_LARGE", "The backup exceeds the 20 MB export limit.");
    }
    return text;
  }
  if (password.length < BACKUP_MIN_PASSWORD_LENGTH) {
    throw new BackupError("PASSWORD_TOO_SHORT", "Choose a password with at least 8 characters.");
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const saltText = base64(salt);
  const ivText = base64(iv);
  const key = await deriveAesKey(password, salt);
  const encryptedHeader = { ...header, encrypted: true };
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encryptionAad(encryptedHeader, saltText, ivText) },
    key,
    ENCODER.encode(dataText)
  );
  const text = JSON.stringify({
    ...encryptedHeader,
    kdf: "PBKDF2-HMAC-SHA256",
    iterations: BACKUP_PBKDF2_ITERATIONS,
    cipher: "AES-256-GCM",
    salt: saltText,
    iv: ivText,
    ciphertext: base64(new Uint8Array(ciphertext)),
  });
  if (ENCODER.encode(text).byteLength > BACKUP_MAX_BYTES) {
    throw new BackupError("FILE_TOO_LARGE", "The backup exceeds the 20 MB export limit.");
  }
  return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) invalidContent();
  return value;
}

function stringOrNull(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") invalidContent();
  return value;
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function numberOrNull(value: unknown, fallback: number | null = null): number | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) invalidContent();
  return value;
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every(isRecord)) invalidContent();
  return value;
}

function uniqueIds(rows: Array<{ id: string }>): void {
  const ids = new Set<string>();
  for (const row of rows) {
    if (ids.has(row.id)) invalidContent();
    ids.add(row.id);
  }
}

export function validateBackupData(value: unknown, createdAt: string): ImportSnapshot {
  if (!isRecord(value)) invalidContent();
  const childRows = arrayOfRecords(value.children);
  const visitRows = arrayOfRecords(value.visits);
  const indicatorRows = arrayOfRecords(value.indicator_results);
  const immunizationRows = arrayOfRecords(value.immunizations);
  const milestoneRows = value.milestone_observations === undefined ? [] : arrayOfRecords(value.milestone_observations);
  const checkpointRows = value.milestone_checkpoints === undefined ? [] : arrayOfRecords(value.milestone_checkpoints);
  if (!isRecord(value.settings)) invalidContent();

  const children: Child[] = childRows.map((row) => {
    const id = requiredString(row.id);
    const sex = row.sex;
    const malaria = row.malaria_vaccine_area ?? "unknown";
    const yellow = row.yellow_fever_area ?? "unknown";
    if ((sex !== "male" && sex !== "female") || !["yes", "no", "unknown"].includes(String(malaria)) || !["yes", "no", "unknown"].includes(String(yellow))) invalidContent();
    if (!validDate(row.date_of_birth)) invalidContent();
    const created = row.created_at === undefined ? createdAt : requiredString(row.created_at);
    const updated = row.updated_at === undefined ? created : requiredString(row.updated_at);
    if (!validTimestamp(created) || !validTimestamp(updated)) invalidContent();
    return {
      id,
      first_name: requiredString(row.first_name),
      last_name: requiredString(row.last_name),
      sex,
      date_of_birth: row.date_of_birth,
      gestational_age_weeks: numberOrNull(row.gestational_age_weeks, 40)!,
      birth_weight_kg: numberOrNull(row.birth_weight_kg, 0)!,
      birth_length_cm: numberOrNull(row.birth_length_cm),
      birth_head_circumference_cm: numberOrNull(row.birth_head_circumference_cm),
      malaria_vaccine_area: malaria as Child["malaria_vaccine_area"],
      yellow_fever_area: yellow as Child["yellow_fever_area"],
      created_at: created,
      updated_at: updated,
    };
  });
  uniqueIds(children);
  const childIds = new Set(children.map((child) => child.id));

  const milestone_observations: MilestoneObservation[] = milestoneRows.map((row) => {
    if (!childIds.has(String(row.child_id)) || typeof row.milestone_code !== "string" || !/^M(?:02|04|06|09|12|15|18|24|30|36|48|60)_(?:SOC|LAN|COG|MOV)_\d{2}$/.test(row.milestone_code)) invalidContent();
    if (!["yes", "not_yet", "not_sure"].includes(String(row.answer))) invalidContent();
    const observed_date = row.observed_date === null || row.observed_date === undefined ? null : row.observed_date;
    if (observed_date !== null && (!validDate(observed_date) || observed_date > localDateString() || observed_date < children.find((child) => child.id === row.child_id)!.date_of_birth)) invalidContent();
    const note = stringOrNull(row.note);
    if (note !== null && note.length > 280) invalidContent();
    const updated_at = row.updated_at === undefined ? createdAt : requiredString(row.updated_at);
    if (!validTimestamp(updated_at)) invalidContent();
    return { id: row.id === undefined ? crypto.randomUUID() : requiredString(row.id), child_id: String(row.child_id), milestone_code: row.milestone_code, answer: row.answer as MilestoneObservation["answer"], observed_date, note, updated_at };
  });
  uniqueIds(milestone_observations);
  const milestoneKeys = new Set<string>();
  for (const row of milestone_observations) { const key = `${row.child_id}:${row.milestone_code}`; if (milestoneKeys.has(key)) invalidContent(); milestoneKeys.add(key); }
  const checkpointMonths = [2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60];
  const milestone_checkpoints: MilestoneCheckpointFlag[] = checkpointRows.map((row) => {
    if (!childIds.has(String(row.child_id)) || !checkpointMonths.includes(Number(row.checkpoint_months)) || typeof row.lost_skill !== "boolean") invalidContent();
    const updated_at = row.updated_at === undefined ? createdAt : requiredString(row.updated_at);
    if (!validTimestamp(updated_at)) invalidContent();
    return { child_id: String(row.child_id), checkpoint_months: Number(row.checkpoint_months), lost_skill: row.lost_skill, updated_at };
  });
  const checkpointKeys = new Set<string>();
  for (const row of milestone_checkpoints) { const key = `${row.child_id}:${row.checkpoint_months}`; if (checkpointKeys.has(key)) invalidContent(); checkpointKeys.add(key); }

  const visits: Visit[] = visitRows.map((row) => {
    const id = requiredString(row.id);
    const child_id = requiredString(row.child_id);
    if (!childIds.has(child_id) || !validDate(row.visit_date)) invalidContent();
    const created_at = row.created_at === undefined ? createdAt : requiredString(row.created_at);
    if (!validTimestamp(created_at)) invalidContent();
    const age = numberOrNull(row.age_in_days);
    if (age === null || !Number.isInteger(age) || age < 0) invalidContent();
    const lying = row.length_measured_lying ?? true;
    const oedema = row.bilateral_oedema ?? false;
    if (typeof lying !== "boolean" || typeof oedema !== "boolean") invalidContent();
    return {
      id,
      child_id,
      visit_date: row.visit_date,
      age_in_days: age,
      weight_kg: numberOrNull(row.weight_kg),
      length_height_cm: numberOrNull(row.length_height_cm),
      length_measured_lying: lying,
      head_circumference_cm: numberOrNull(row.head_circumference_cm),
      muac_cm: numberOrNull(row.muac_cm),
      bilateral_oedema: oedema,
      clinical_notes: stringOrNull(row.clinical_notes),
      created_at,
    };
  });
  uniqueIds(visits);
  const visitById = new Map(visits.map((visit) => [visit.id, visit]));

  const indicator_results: IndicatorResult[] = indicatorRows.map((row) => {
    const id = requiredString(row.id);
    const visit_id = requiredString(row.visit_id);
    const child_id = requiredString(row.child_id);
    const visit = visitById.get(visit_id);
    if (!visit || visit.child_id !== child_id) invalidContent();
    if (!["wfa", "haz", "whz", "hcz", "muac"].includes(String(row.indicator))) invalidContent();
    const calculated_at = row.calculated_at === undefined ? createdAt : requiredString(row.calculated_at);
    if (!validTimestamp(calculated_at)) invalidContent();
    return {
      id,
      visit_id,
      child_id,
      indicator: row.indicator as IndicatorResult["indicator"],
      z_score: numberOrNull(row.z_score),
      classification: requiredString(row.classification),
      reference_version: requiredString(row.reference_version),
      calculated_at,
    };
  });
  uniqueIds(indicator_results);

  const immunizations: Immunization[] = immunizationRows.map((row) => {
    const id = requiredString(row.id);
    const child_id = requiredString(row.child_id);
    if (!childIds.has(child_id) || !validDate(row.date_administered)) invalidContent();
    const dose = numberOrNull(row.dose_number);
    if (dose === null || !Number.isInteger(dose) || dose < 1) invalidContent();
    const created_at = row.created_at === undefined ? createdAt : requiredString(row.created_at);
    if (!validTimestamp(created_at)) invalidContent();
    return {
      id,
      child_id,
      vaccine_code: requiredString(row.vaccine_code),
      dose_number: dose,
      date_administered: row.date_administered,
      batch_number: stringOrNull(row.batch_number),
      facility_name: stringOrNull(row.facility_name),
      notes: stringOrNull(row.notes),
      created_at,
    };
  });
  uniqueIds(immunizations);
  const doseKeys = new Set<string>();
  for (const dose of immunizations) {
    const key = `${dose.child_id}|${dose.vaccine_code}`;
    if (doseKeys.has(key)) invalidContent();
    doseKeys.add(key);
  }

  const settings: Record<string, string> = {};
  for (const [key, settingValue] of Object.entries(value.settings)) {
    if (!BACKUP_SETTINGS.has(key) || typeof settingValue !== "string") invalidContent();
    if (key === "language" && settingValue !== "en" && settingValue !== "sw") invalidContent();
    if (key !== "language" && settingValue !== "true" && settingValue !== "false") invalidContent();
    settings[key] = settingValue;
  }
  return { children, visits, indicatorResults: indicator_results, immunizations, milestoneObservations: milestone_observations, milestoneCheckpoints: milestone_checkpoints, settings };
}

export async function decodeBackupText(
  text: string,
  password?: string,
  currentSchemaVersion = CURRENT_SCHEMA_VERSION
): Promise<{ header: BackupHeader; snapshot: ImportSnapshot }> {
  if (ENCODER.encode(text).byteLength > BACKUP_MAX_BYTES) {
    throw new BackupError("FILE_TOO_LARGE", "Backup files must be 20 MB or smaller.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError("INVALID_FILE", "This file is not a valid Mama na Mtoto backup.");
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT) {
    throw new BackupError("UNSUPPORTED_FORMAT", "This is not a supported Mama na Mtoto backup.");
  }
  if (typeof parsed.format_version !== "number" || parsed.format_version < 1) {
    throw new BackupError("INVALID_FILE", "The backup format version is invalid.");
  }
  if (parsed.format_version > BACKUP_FORMAT_VERSION) {
    throw new BackupError("NEWER_FORMAT", "This backup was created by a newer app version.");
  }
  if (typeof parsed.schema_version !== "number" || parsed.schema_version < 1) {
    throw new BackupError("INVALID_FILE", "The backup schema version is invalid.");
  }
  if (parsed.schema_version > currentSchemaVersion) {
    throw new BackupError("NEWER_SCHEMA", "This backup uses a newer database schema.");
  }
  if (!validTimestamp(parsed.created_at) || typeof parsed.app_version !== "string" || typeof parsed.encrypted !== "boolean") {
    throw new BackupError("INVALID_FILE", "The backup header is incomplete.");
  }

  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    format_version: parsed.format_version,
    schema_version: parsed.schema_version,
    app_version: parsed.app_version,
    created_at: parsed.created_at,
    encrypted: parsed.encrypted,
  };
  const envelopeKeys = parsed.encrypted
    ? ["format", "format_version", "schema_version", "app_version", "created_at", "encrypted", "kdf", "iterations", "cipher", "salt", "iv", "ciphertext"]
    : ["format", "format_version", "schema_version", "app_version", "created_at", "encrypted", "data", "checksum"];
  if (Object.keys(parsed).some((key) => !envelopeKeys.includes(key))) {
    if (parsed.encrypted) {
      throw new BackupError("WRONG_PASSWORD_OR_DAMAGED", "Wrong password or damaged file.");
    }
    throw new BackupError("INVALID_FILE", "The backup file contains unsupported fields.");
  }
  let data: unknown;

  if (parsed.encrypted) {
    if (password === undefined) throw new BackupError("PASSWORD_REQUIRED", "Enter the backup password.");
    try {
      if (
        parsed.kdf !== "PBKDF2-HMAC-SHA256" ||
        parsed.cipher !== "AES-256-GCM" ||
        parsed.iterations !== BACKUP_PBKDF2_ITERATIONS ||
        typeof parsed.salt !== "string" ||
        typeof parsed.iv !== "string" ||
        typeof parsed.ciphertext !== "string"
      ) throw new Error("invalid encrypted envelope");
      const salt = fromBase64(parsed.salt);
      const iv = fromBase64(parsed.iv);
      if (salt.length !== 16 || iv.length !== 12) throw new Error("invalid encrypted envelope");
      const key = await deriveAesKey(password, salt);
      const clear = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: encryptionAad(header, parsed.salt, parsed.iv) },
        key,
        fromBase64(parsed.ciphertext)
      );
      data = JSON.parse(DECODER.decode(clear));
    } catch {
      throw new BackupError("WRONG_PASSWORD_OR_DAMAGED", "Wrong password or damaged file.");
    }
  } else {
    if (typeof parsed.checksum !== "string" || !("data" in parsed)) {
      throw new BackupError("INVALID_FILE", "The backup file is incomplete.");
    }
    const dataText = JSON.stringify(parsed.data);
    if (await checksum(dataText) !== parsed.checksum) {
      throw new BackupError("WRONG_PASSWORD_OR_DAMAGED", "Wrong password or damaged file.");
    }
    data = parsed.data;
  }

  return { header, snapshot: validateBackupData(data, header.created_at) };
}

export async function prepareBackupRestore(text: string, password?: string) {
  return decodeBackupText(text, password);
}

export function backupNeedsPassword(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) && parsed.encrypted === true;
  } catch {
    return false;
  }
}

export async function restoreBackupText(
  database: Database,
  text: string,
  password?: string
): Promise<{ createdAt: string; children: number; visits: number; doses: number }> {
  const decoded = await decodeBackupText(text, password);
  await database.importSnapshot(decoded.snapshot);
  return {
    createdAt: decoded.header.created_at,
    children: decoded.snapshot.children.length,
    visits: decoded.snapshot.visits.length,
    doses: decoded.snapshot.immunizations.length,
  };
}

export async function cleanupBackupTempFiles(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { Directory, Filesystem } = await import("@capacitor/filesystem");
  try {
    const listing = await Filesystem.readdir({ path: ".", directory: Directory.Cache });
    await Promise.all(listing.files
      .filter((file) => file.name.startsWith(BACKUP_FILENAME_PREFIX))
      .map((file) => Filesystem.deleteFile({ path: file.name, directory: Directory.Cache }).catch(() => {})));
  } catch {
    // Cache cleanup is best-effort; backups remain reproducible from the database.
  }
}

function downloadWeb(filename: string, text: string): void {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function createAndShareBackup(
  database: Database,
  password?: string,
  now = new Date()
): Promise<{ filename: string; bytes: number }> {
  const data = await collectBackupData(database);
  const text = await createBackupText(data, password, now.toISOString());
  const filename = `${BACKUP_FILENAME_PREFIX}${now.toISOString().slice(0, 10)}.json`;
  if (Capacitor.isNativePlatform()) {
    const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    await cleanupBackupTempFiles();
    const file = await Filesystem.writeFile({
      path: filename,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { withLockSuspended } = await import("@/lib/lock/service");
    await withLockSuspended(async () => {
      await Share.share({
        title: "Mama na Mtoto backup",
        url: file.uri,
        dialogTitle: "Save Mama na Mtoto backup",
      });
    });
  } else {
    if (typeof document === "undefined") throw new BackupError("EXPORT_FAILED", "Backup export is unavailable.");
    downloadWeb(filename, text);
  }
  await recordBackupHandedToShareSheet(database.settings, now.toISOString());
  return { filename, bytes: ENCODER.encode(text).byteLength };
}
