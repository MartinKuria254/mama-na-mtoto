/**
 * Encrypted Local Backup and Share Module.
 *
 * Implements local offline backup and restore of the encrypted SQLite database
 * or JSON export using Capacitor Filesystem and Capacitor Share.
 *
 * PRIVACY RULE:
 * Backups are stored strictly on local device storage and can only be shared
 * directly by the user (e.g. to a local USB drive, SD card, or peer device via Share sheet).
 * No remote servers, cloud backups, or automated synchronization.
 */

/** Native I/O will use `@capacitor/filesystem` and `@capacitor/share` when this stub is implemented. */

export interface EncryptedBackupMetadata {
  version: string;
  timestamp: string; // ISO string
  checksum: string;
}

/**
 * Creates an encrypted export file of all local application data.
 *
 * @param passphrase - User-provided passphrase to derive key and encrypt archive.
 * @returns Path to the exported backup file on the device filesystem.
 * @throws Error("not implemented")
 */
export async function createLocalBackup(_passphrase: string): Promise<string> {
  // TODO: Export SQLite database / serialized tables encrypted with AES-GCM via WebCrypto.
  throw new Error("not implemented: createLocalBackup");
}

/**
 * Shares the local backup file using the native Android share sheet.
 *
 * @param filePath - Local URI of the file to share.
 * @throws Error("not implemented")
 */
export async function shareBackupFile(_filePath: string): Promise<void> {
  // TODO: Invoke Share.share({ title: "Mama na Mtoto Backup", url: filePath })
  throw new Error("not implemented: shareBackupFile");
}

/**
 * Restores local database state from an encrypted backup archive.
 *
 * @param fileData - Raw bytes or string of the backup file.
 * @param passphrase - User-provided passphrase to decrypt archive.
 * @throws Error("not implemented")
 */
export async function restoreLocalBackup(_fileData: Uint8Array, _passphrase: string): Promise<void> {
  // TODO: Decrypt and validate schema/checksum before applying to SQLite.
  throw new Error("not implemented: restoreLocalBackup");
}
