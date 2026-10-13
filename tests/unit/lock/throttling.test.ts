import { describe, it, expect } from "vitest";
import {
  checkLockout,
  getLockoutDurationSeconds,
  registerFailedAttempt,
  registerSuccessfulAttempt,
} from "@/lib/lock/throttling";
import { InMemoryLockStorage } from "@/lib/lock/storage";
import type { LockRecord } from "@/lib/lock/types";

describe("Attempt throttling and lockout", () => {
  const baseRecord: LockRecord = {
    version: 1,
    salt: "0102030405060708090a0b0c0d0e0f10",
    pin_hash: "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789",
    iterations: 100_000,
    failed_attempts: 0,
    locked_until: null,
    biometric_enabled: false,
  };

  it("escalates lockout durations correctly per step", () => {
    expect(getLockoutDurationSeconds(0)).toBe(0);
    expect(getLockoutDurationSeconds(4)).toBe(0);
    expect(getLockoutDurationSeconds(5)).toBe(30);
    expect(getLockoutDurationSeconds(6)).toBe(60);
    expect(getLockoutDurationSeconds(7)).toBe(300);
    expect(getLockoutDurationSeconds(8)).toBe(900);
    expect(getLockoutDurationSeconds(9)).toBe(3600);
    expect(getLockoutDurationSeconds(20)).toBe(3600);
  });

  it("produces no lockout through 4 failures, and 30s lockout at the 5th", () => {
    const t0 = new Date("2026-10-13T12:00:00.000Z");
    let record = baseRecord;

    // Attempts 1 to 4
    for (let i = 1; i <= 4; i++) {
      record = registerFailedAttempt(record, t0);
      expect(record.failed_attempts).toBe(i);
      expect(record.locked_until).toBeNull();
      const status = checkLockout(record, t0);
      expect(status.isLockedOut).toBe(false);
      expect(status.remainingSeconds).toBe(0);
    }

    // 5th attempt
    record = registerFailedAttempt(record, t0);
    expect(record.failed_attempts).toBe(5);
    expect(record.locked_until).toBe("2026-10-13T12:00:30.000Z");

    const status5 = checkLockout(record, t0);
    expect(status5.isLockedOut).toBe(true);
    expect(status5.remainingSeconds).toBe(30);

    // 10 seconds later
    const t10 = new Date("2026-10-13T12:00:10.000Z");
    const status10 = checkLockout(record, t10);
    expect(status10.isLockedOut).toBe(true);
    expect(status10.remainingSeconds).toBe(20);

    // After 30 seconds
    const t30 = new Date("2026-10-13T12:00:30.000Z");
    const status30 = checkLockout(record, t30);
    expect(status30.isLockedOut).toBe(false);
    expect(status30.remainingSeconds).toBe(0);
  });

  it("escalates lockout through 6th, 7th, 8th, and 9th failures", () => {
    const t0 = new Date("2026-10-13T12:00:00.000Z");
    let record: LockRecord = { ...baseRecord, failed_attempts: 5, locked_until: "2026-10-13T12:00:30.000Z" };

    // 6th attempt (1 min = 60s)
    record = registerFailedAttempt(record, t0);
    expect(record.failed_attempts).toBe(6);
    expect(record.locked_until).toBe("2026-10-13T12:01:00.000Z");

    // 7th attempt (5 min = 300s)
    record = registerFailedAttempt(record, t0);
    expect(record.failed_attempts).toBe(7);
    expect(record.locked_until).toBe("2026-10-13T12:05:00.000Z");

    // 8th attempt (15 min = 900s)
    record = registerFailedAttempt(record, t0);
    expect(record.failed_attempts).toBe(8);
    expect(record.locked_until).toBe("2026-10-13T12:15:00.000Z");

    // 9th attempt (1 hour = 3600s)
    record = registerFailedAttempt(record, t0);
    expect(record.failed_attempts).toBe(9);
    expect(record.locked_until).toBe("2026-10-13T13:00:00.000Z");
  });

  it("resets failure counter and lockout on success", () => {
    const record: LockRecord = {
      ...baseRecord,
      failed_attempts: 5,
      locked_until: "2026-10-13T12:00:30.000Z",
    };

    const reset = registerSuccessfulAttempt(record);
    expect(reset.failed_attempts).toBe(0);
    expect(reset.locked_until).toBeNull();
  });

  it("keeps lockout in force if device clock moves backwards", () => {
    const t0 = new Date("2026-10-13T12:00:00.000Z");
    const record = registerFailedAttempt(
      { ...baseRecord, failed_attempts: 4 },
      t0
    );
    expect(record.locked_until).toBe("2026-10-13T12:00:30.000Z");

    // Device clock moves backwards to 11:50:00
    const clockBackward = new Date("2026-10-13T11:50:00.000Z");
    const check = checkLockout(record, clockBackward, t0);

    expect(check.isLockedOut).toBe(true);
    // Must not be shortened
    expect(check.remainingSeconds).toBeGreaterThanOrEqual(30);
  });

  it("persists round-trip through the storage interface", async () => {
    const storage = new InMemoryLockStorage();
    const t0 = new Date("2026-10-13T12:00:00.000Z");
    const throttled = registerFailedAttempt(
      { ...baseRecord, failed_attempts: 4 },
      t0
    );

    await storage.setRecord(throttled);
    const loaded = await storage.getRecord();

    expect(loaded).not.toBeNull();
    expect(loaded?.failed_attempts).toBe(5);
    expect(loaded?.locked_until).toBe("2026-10-13T12:00:30.000Z");
  });
});
