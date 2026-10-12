import { describe, it, expect, vi } from "vitest";
import {
  generateEncryptionKey,
  isEncryptionKeyStored,
  ensureEncryptionKey,
  clearEncryptionKey,
  type SQLiteConnectionLike,
} from "@/lib/security/encryption-key";

describe("Encryption Key Lifecycle", () => {
  describe("generateEncryptionKey", () => {
    it("generates a 64-character hex string (32 bytes / 256 bits)", () => {
      const key = generateEncryptionKey();
      expect(key).toHaveLength(64);
      expect(key).toMatch(/^[0-9a-f]{64}$/);
    });

    it("generates distinct keys on consecutive calls", () => {
      const key1 = generateEncryptionKey();
      const key2 = generateEncryptionKey();
      expect(key1).not.toBe(key2);
    });
  });

  describe("isEncryptionKeyStored", () => {
    it("returns true if secret is reported as stored", async () => {
      const mockSqlite: SQLiteConnectionLike = {
        isSecretStored: vi.fn().mockResolvedValue({ result: true }),
        setEncryptionSecret: vi.fn().mockResolvedValue(undefined),
      };

      const result = await isEncryptionKeyStored(mockSqlite);
      expect(result).toBe(true);
      expect(mockSqlite.isSecretStored).toHaveBeenCalledTimes(1);
    });

    it("returns false if secret is not stored", async () => {
      const mockSqlite: SQLiteConnectionLike = {
        isSecretStored: vi.fn().mockResolvedValue({ result: false }),
        setEncryptionSecret: vi.fn().mockResolvedValue(undefined),
      };

      const result = await isEncryptionKeyStored(mockSqlite);
      expect(result).toBe(false);
    });
  });

  describe("ensureEncryptionKey", () => {
    it("generates and stores a new key when not previously stored", async () => {
      let storedSecret: string | null = null;
      const mockSqlite: SQLiteConnectionLike = {
        isSecretStored: vi.fn().mockImplementation(async () => ({
          result: storedSecret !== null,
        })),
        setEncryptionSecret: vi.fn().mockImplementation(async (secret: string) => {
          storedSecret = secret;
        }),
      };

      const outcome = await ensureEncryptionKey(mockSqlite);
      expect(outcome.isNew).toBe(true);
      expect(mockSqlite.setEncryptionSecret).toHaveBeenCalledTimes(1);
      expect(storedSecret).toMatch(/^[0-9a-f]{64}$/);
    });

    it("does not overwrite key if already stored", async () => {
      const mockSqlite: SQLiteConnectionLike = {
        isSecretStored: vi.fn().mockResolvedValue({ result: true }),
        setEncryptionSecret: vi.fn().mockResolvedValue(undefined),
      };

      const outcome = await ensureEncryptionKey(mockSqlite);
      expect(outcome.isNew).toBe(false);
      expect(mockSqlite.setEncryptionSecret).not.toHaveBeenCalled();
    });
  });

  describe("clearEncryptionKey", () => {
    it("calls clearEncryptionSecret on the sqlite instance if available", async () => {
      const clearFn = vi.fn().mockResolvedValue(undefined);
      const mockSqlite: SQLiteConnectionLike = {
        isSecretStored: vi.fn().mockResolvedValue({ result: true }),
        setEncryptionSecret: vi.fn().mockResolvedValue(undefined),
        clearEncryptionSecret: clearFn,
      };

      await clearEncryptionKey(mockSqlite);
      expect(clearFn).toHaveBeenCalledTimes(1);
    });
  });
});
