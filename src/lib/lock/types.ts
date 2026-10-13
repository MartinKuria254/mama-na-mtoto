/**
 * App Lock Type Definitions.
 */

export interface LockRecord {
  version: number;
  salt: string; // hex-encoded 16-byte random salt
  pin_hash: string; // hex-encoded PBKDF2-SHA-256 hash
  iterations: number;
  failed_attempts: number;
  locked_until: string | null; // ISO 8601 string or null if not locked out
  biometric_enabled: boolean;
}

export type LockState = "locked" | "unlocked" | "locking_suspended";

export type AutoLockDelay = 0 | 30 | 300; // immediately, 30s, 5m

export interface LockStorage {
  getRecord(): Promise<LockRecord | null>;
  setRecord(record: LockRecord): Promise<void>;
  clearRecord(): Promise<void>;
}
