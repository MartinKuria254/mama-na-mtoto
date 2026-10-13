import { describe, it, expect } from "vitest";
import {
  constantTimeEqual,
  constantTimeEqualHex,
  generateSalt,
  hashPin,
  validatePinRules,
  verifyPin,
} from "@/lib/lock/crypto";
import { LOCK_PBKDF2_ITERATIONS } from "@/lib/lock/config";

describe("PIN crypto and rule validation", () => {
  describe("validatePinRules", () => {
    it("accepts valid 4 to 6 digit non-trivial PINs", () => {
      expect(validatePinRules("5829").valid).toBe(true);
      expect(validatePinRules("19385").valid).toBe(true);
      expect(validatePinRules("938201").valid).toBe(true);
    });

    it("rejects PINs that are too short or too long", () => {
      expect(validatePinRules("123").valid).toBe(false);
      expect(validatePinRules("1234567").valid).toBe(false);
    });

    it("rejects non-numeric PINs", () => {
      expect(validatePinRules("123a").valid).toBe(false);
      expect(validatePinRules("abcd").valid).toBe(false);
      expect(validatePinRules("").valid).toBe(false);
    });

    it("rejects all-same digits", () => {
      expect(validatePinRules("0000").valid).toBe(false);
      expect(validatePinRules("1111").valid).toBe(false);
      expect(validatePinRules("999999").valid).toBe(false);
    });

    it("rejects simple sequential digits (ascending and descending)", () => {
      expect(validatePinRules("0123").valid).toBe(false);
      expect(validatePinRules("1234").valid).toBe(false);
      expect(validatePinRules("23456").valid).toBe(false);
      expect(validatePinRules("123456").valid).toBe(false);
      expect(validatePinRules("4321").valid).toBe(false);
      expect(validatePinRules("3210").valid).toBe(false);
      expect(validatePinRules("654321").valid).toBe(false);
    });
  });

  describe("hashPin and verifyPin", () => {
    it("verifies correct PIN and rejects wrong PIN", async () => {
      const pin = "7391";
      const salt = generateSalt();
      const hash = await hashPin(pin, salt, 10_000);

      const saltHex = Array.from(salt, (b) => b.toString(16).padStart(2, "0")).join("");

      const isCorrect = await verifyPin(pin, saltHex, hash, 10_000);
      expect(isCorrect).toBe(true);

      const isWrong = await verifyPin("7392", saltHex, hash, 10_000);
      expect(isWrong).toBe(false);
    });

    it("generates unique salts producing different hashes for identical PINs", async () => {
      const pin = "8402";
      const salt1 = generateSalt();
      const salt2 = generateSalt();

      expect(salt1).not.toEqual(salt2);

      const hash1 = await hashPin(pin, salt1, 10_000);
      const hash2 = await hashPin(pin, salt2, 10_000);

      expect(hash1).not.toBe(hash2);
    });

    it("uses constant-time comparison helper correctly", () => {
      const a = new Uint8Array([1, 2, 3, 4]);
      const b = new Uint8Array([1, 2, 3, 4]);
      const c = new Uint8Array([1, 2, 3, 5]);
      const d = new Uint8Array([1, 2, 3]);

      expect(constantTimeEqual(a, b)).toBe(true);
      expect(constantTimeEqual(a, c)).toBe(false);
      expect(constantTimeEqual(a, d)).toBe(false);

      expect(constantTimeEqualHex("01020304", "01020304")).toBe(true);
      expect(constantTimeEqualHex("01020304", "01020305")).toBe(false);
      expect(constantTimeEqualHex("01020304", "010203")).toBe(false);
    });

    it("benchmarks PBKDF2 iteration performance", async () => {
      const pin = "6194";
      const salt = generateSalt();
      const start = performance.now();
      await hashPin(pin, salt, LOCK_PBKDF2_ITERATIONS);
      const durationMs = performance.now() - start;

      // Ensure that 100,000 iterations finishes in reasonable time (< 1000ms on desktop/CI)
      expect(durationMs).toBeGreaterThan(0);
      expect(durationMs).toBeLessThan(1500);
    });
  });
});
