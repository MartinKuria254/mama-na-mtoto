/**
 * Database Encryption Key Lifecycle Management.
 *
 * Handles creation, storage, and retrieval of the SQLCipher database encryption key.
 *
 * Hardware-backed storage:
 * On native Android (API 23+), @capacitor-community/sqlite uses EncryptedSharedPreferences,
 * which delegates master key management to the Android Keystore system. The Android Keystore
 * protects keys using hardware security modules (TEE - Trusted Execution Environment or StrongBox)
 * where available.
 *
 * Privacy & Security Rules:
 * - Key is 32 random bytes (256-bit AES / SQLCipher passphrase).
 * - Key bytes are NEVER written to plain localStorage, public Preferences, or debug logs.
 * - Key generation occurs once on first run, then stored in secure hardware-backed store.
 */

export interface SQLiteConnectionLike {
  isSecretStored(): Promise<{ result?: boolean }>;
  setEncryptionSecret(passphrase: string): Promise<void>;
  checkEncryptionSecret?(passphrase: string): Promise<{ result?: boolean }>;
  clearEncryptionSecret?(): Promise<void>;
}

/**
 * Generates a cryptographically secure 256-bit random key as a 64-character hex string.
 */
export function generateEncryptionKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Checks whether an encryption secret is already stored in secure storage.
 */
export async function isEncryptionKeyStored(sqlite: SQLiteConnectionLike): Promise<boolean> {
  const check = await sqlite.isSecretStored();
  return Boolean(check?.result);
}

/**
 * Ensures an encryption key exists in secure hardware-backed storage.
 * If not already stored, generates a fresh 256-bit key and stores it via setEncryptionSecret.
 *
 * @returns true if a new key was generated, false if existing key was already present.
 */
export async function ensureEncryptionKey(sqlite: SQLiteConnectionLike): Promise<{ isNew: boolean }> {
  const alreadyStored = await isEncryptionKeyStored(sqlite);
  if (alreadyStored) {
    return { isNew: false };
  }

  const key = generateEncryptionKey();
  await sqlite.setEncryptionSecret(key);
  return { isNew: true };
}

/**
 * Clears the stored encryption secret (used during full wipe or tests).
 */
export async function clearEncryptionKey(sqlite: SQLiteConnectionLike): Promise<void> {
  if (sqlite.clearEncryptionSecret) {
    await sqlite.clearEncryptionSecret();
  }
}
