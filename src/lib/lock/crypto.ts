/**
 * App Lock Cryptographic & Validation Operations.
 *
 * Uses standard Web Crypto API (PBKDF2 with SHA-256) and constant-time comparisons.
 * PRIVACY: Never logs PINs, hashes, or salts.
 */

import {
  LOCK_MAX_PIN_LENGTH,
  LOCK_MIN_PIN_LENGTH,
  LOCK_PBKDF2_ITERATIONS,
  LOCK_SALT_BYTES,
} from "./config";

const ENCODER = new TextEncoder();

/**
 * Validates PIN rules:
 * - 4 to 6 digits
 * - Numeric only
 * - Rejects all-same digits (e.g. 0000, 1111)
 * - Rejects simple sequences (e.g. 1234, 4321, 0123, 3210, 123456)
 */
export function validatePinRules(pin: string): { valid: boolean; error?: string } {
  if (typeof pin !== "string") {
    return { valid: false, error: "PIN must be a string." };
  }

  if (pin.length < LOCK_MIN_PIN_LENGTH || pin.length > LOCK_MAX_PIN_LENGTH) {
    return {
      valid: false,
      error: `PIN must be between ${LOCK_MIN_PIN_LENGTH} and ${LOCK_MAX_PIN_LENGTH} digits.`,
    };
  }

  if (!/^\d+$/.test(pin)) {
    return { valid: false, error: "PIN must contain only numbers." };
  }

  // Reject all same digits (e.g. "0000", "77777")
  const allSame = pin.split("").every((d) => d === pin[0]);
  if (allSame) {
    return { valid: false, error: "PIN cannot be all the same number." };
  }

  // Reject strictly sequential digits (ascending or descending)
  let isAscending = true;
  let isDescending = true;
  for (let i = 1; i < pin.length; i++) {
    const diff = Number(pin[i]) - Number(pin[i - 1]);
    if (diff !== 1) isAscending = false;
    if (diff !== -1) isDescending = false;
  }

  if (isAscending || isDescending) {
    return { valid: false, error: "PIN cannot be a simple sequence." };
  }

  return { valid: true };
}

/**
 * Compares two byte arrays or hex strings in constant time.
 */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    const bytesA = hexToBytes(a);
    const bytesB = hexToBytes(b);
    return constantTimeEqual(bytesA, bytesB);
  } catch {
    return false;
  }
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new Error("Invalid hex string length");
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

export function generateSalt(length = LOCK_SALT_BYTES): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Derives a PBKDF2-SHA-256 hash of the PIN as a hex string.
 */
export async function hashPin(
  pin: string,
  salt: Uint8Array,
  iterations = LOCK_PBKDF2_ITERATIONS
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    ENCODER.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

/**
 * Verifies a candidate PIN against stored salt, hash, and iteration count in constant time.
 */
export async function verifyPin(
  candidatePin: string,
  saltHex: string,
  expectedHashHex: string,
  iterations: number
): Promise<boolean> {
  try {
    const saltBytes = hexToBytes(saltHex);
    const candidateHashHex = await hashPin(candidatePin, saltBytes, iterations);
    return constantTimeEqualHex(candidateHashHex, expectedHashHex);
  } catch {
    return false;
  }
}
