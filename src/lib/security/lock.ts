/**
 * App Security and Biometric / Device Lock Module.
 *
 * Implements native biometric authentication (fingerprint, face unlock) with
 * device PIN / pattern fallback using `@aparajita/capacitor-biometric-auth`.
 *
 * PLUGIN CHOICE RATIONALE:
 * We chose `@aparajita/capacitor-biometric-auth` because:
 * 1. Fully maintained and compatible with Capacitor 8+.
 * 2. Unifies biometric verification with native device credential fallback (PIN, pattern, password).
 * 3. Supports mock/simulation mode during web development in `next dev` without native device hardware.
 * 4. Provides granular error categorization (hardware unavailable, biometrics not enrolled, user cancelled).
 */

import type { BiometryType } from "@aparajita/capacitor-biometric-auth";

export interface SecurityStatus {
  isAvailable: boolean;
  biometryType: BiometryType;
  hasCredentialsEnrolled: boolean;
  isLocked: boolean;
}

export interface AuthenticateOptions {
  reason?: string;
  cancelTitle?: string;
  allowDeviceCredential?: boolean; // Fallback to PIN/pattern
}

/**
 * Checks biometric hardware capabilities and whether device credentials are set up.
 *
 * @returns Current SecurityStatus.
 * @throws Error("not implemented")
 */
export async function checkSecurityStatus(): Promise<SecurityStatus> {
  // TODO: Query BiometricAuth.checkBiometry()
  throw new Error("not implemented: checkSecurityStatus");
}

/**
 * Prompts user for biometric verification or PIN/pattern unlock.
 *
 * @param options - Prompt configuration.
 * @returns Boolean indicating whether authentication was successful.
 * @throws Error("not implemented")
 */
export async function authenticateCaregiver(_options: AuthenticateOptions = {}): Promise<boolean> {
  // TODO: Call BiometricAuth.authenticate()
  throw new Error("not implemented: authenticateCaregiver");
}

/**
 * Encrypts and securely stores the database encryption key or sensitive credential.
 *
 * @param key - The secret key to protect.
 */
export async function secureStoreKey(key: string): Promise<void> {
  const { Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  const { CapacitorSQLite, SQLiteConnection } = await import("@capacitor-community/sqlite");
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  await sqlite.setEncryptionSecret(key);
}

