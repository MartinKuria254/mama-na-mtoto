/**
 * Lock Record Storage.
 *
 * Implements hardware-isolated single source of truth for the lock record.
 * PRIVACY: Never uses localStorage, SQLite tables, settings table, or backup files.
 * On native Android: Isolated private filesystem (Directory.Data, excluded from backups).
 * On web / unit tests: Isolated in-memory storage adapter.
 */

import { Capacitor } from "@capacitor/core";
import { LOCK_STORAGE_FILENAME } from "./config";
import type { LockRecord, LockStorage } from "./types";

export class CorruptedLockRecordError extends Error {
  constructor(message = "The lock record is invalid or corrupted.") {
    super(message);
    this.name = "CorruptedLockRecordError";
  }
}

function validateLockRecord(data: unknown): LockRecord {
  if (!data || typeof data !== "object") {
    throw new CorruptedLockRecordError("Record is not an object");
  }

  const rec = data as Partial<LockRecord>;
  if (
    typeof rec.version !== "number" ||
    typeof rec.salt !== "string" ||
    typeof rec.pin_hash !== "string" ||
    typeof rec.iterations !== "number" ||
    typeof rec.failed_attempts !== "number" ||
    typeof rec.biometric_enabled !== "boolean" ||
    (rec.locked_until !== null && typeof rec.locked_until !== "string")
  ) {
    throw new CorruptedLockRecordError("Missing or invalid fields in lock record");
  }

  return {
    version: rec.version,
    salt: rec.salt,
    pin_hash: rec.pin_hash,
    iterations: rec.iterations,
    failed_attempts: rec.failed_attempts,
    locked_until: rec.locked_until ?? null,
    biometric_enabled: rec.biometric_enabled,
  };
}

export class InMemoryLockStorage implements LockStorage {
  private record: LockRecord | null = null;
  private shouldFailNextRead = false;

  simulateCorruption(enable = true): void {
    this.shouldFailNextRead = enable;
  }

  async getRecord(): Promise<LockRecord | null> {
    if (this.shouldFailNextRead) {
      throw new CorruptedLockRecordError("Simulated storage read error / corruption");
    }
    if (!this.record) return null;
    return JSON.parse(JSON.stringify(this.record));
  }

  async setRecord(record: LockRecord): Promise<void> {
    const validated = validateLockRecord(record);
    this.record = JSON.parse(JSON.stringify(validated));
  }

  async clearRecord(): Promise<void> {
    this.record = null;
  }
}

export class NativeFileLockStorage implements LockStorage {
  async getRecord(): Promise<LockRecord | null> {
    const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
    try {
      const result = await Filesystem.readFile({
        path: LOCK_STORAGE_FILENAME,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });

      const content = typeof result.data === "string" ? result.data : "";
      if (!content.trim()) return null;

      const parsed: unknown = JSON.parse(content);
      return validateLockRecord(parsed);
    } catch (err: unknown) {
      // File not found is a normal empty state
      if (
        err &&
        typeof err === "object" &&
        "message" in err &&
        typeof (err as { message: string }).message === "string" &&
        ((err as { message: string }).message.includes("does not exist") ||
          (err as { message: string }).message.includes("File does not exist"))
      ) {
        return null;
      }

      // If it exists but JSON parse fails or invalid structure
      if (err instanceof CorruptedLockRecordError) {
        throw err;
      }
      if (err instanceof SyntaxError) {
        throw new CorruptedLockRecordError("Unparseable JSON in lock file");
      }
      return null;
    }
  }

  async setRecord(record: LockRecord): Promise<void> {
    const validated = validateLockRecord(record);
    const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
    await Filesystem.writeFile({
      path: LOCK_STORAGE_FILENAME,
      directory: Directory.Data,
      data: JSON.stringify(validated),
      encoding: Encoding.UTF8,
    });
  }

  async clearRecord(): Promise<void> {
    const { Directory, Filesystem } = await import("@capacitor/filesystem");
    try {
      await Filesystem.deleteFile({
        path: LOCK_STORAGE_FILENAME,
        directory: Directory.Data,
      });
    } catch {
      // Best-effort cleanup
    }
  }
}

let activeStorage: LockStorage | null = null;

export function getLockStorage(): LockStorage {
  if (activeStorage) return activeStorage;
  if (Capacitor.isNativePlatform()) {
    activeStorage = new NativeFileLockStorage();
  } else {
    activeStorage = new InMemoryLockStorage();
  }
  return activeStorage;
}

export function setCustomLockStorage(storage: LockStorage | null): void {
  activeStorage = storage;
}
