import { beforeEach, describe, expect, it, vi } from "vitest";

const { isNativePlatform, checkPermissions, requestPermissions, withLockSuspended } = vi.hoisted(
  () => ({
    isNativePlatform: vi.fn(() => true),
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    withLockSuspended: vi.fn((operation: () => Promise<unknown>) => operation()),
  })
);

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform,
  },
}));

vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    checkPermissions,
    requestPermissions,
  },
}));

vi.mock("@/lib/lock/service", () => ({
  withLockSuspended,
}));

import {
  NOTIFICATION_PERMISSION_TIMEOUT_MS,
  requestReminderPermission,
} from "@/lib/reminders/scheduler";

describe("native reminder permission", () => {
  beforeEach(() => {
    vi.useRealTimers();
    isNativePlatform.mockReturnValue(true);
    checkPermissions.mockReset();
    checkPermissions.mockResolvedValue({ display: "prompt" });
    requestPermissions.mockReset();
    withLockSuspended.mockClear();
  });

  it("calls Capacitor LocalNotifications.requestPermissions on an explicit request", async () => {
    requestPermissions.mockResolvedValue({ display: "prompt" });

    await expect(requestReminderPermission()).resolves.toBe("prompt");
    expect(requestPermissions).toHaveBeenCalledOnce();
    expect(checkPermissions).toHaveBeenCalledOnce();
    expect(withLockSuspended).toHaveBeenCalledOnce();
  });

  it("returns the permission result reported by the native plugin", async () => {
    requestPermissions.mockResolvedValue({ display: "granted" });

    await expect(requestReminderPermission()).resolves.toBe("granted");
  });

  it.each(["granted", "denied", "prompt"] as const)(
    "preserves a %s plugin permission result",
    async (display) => {
      requestPermissions.mockResolvedValue({ display });

      await expect(requestReminderPermission()).resolves.toBe(display);
    }
  );

  it("does not request again when the initial native permission check is already granted", async () => {
    checkPermissions.mockResolvedValue({ display: "granted" });

    await expect(requestReminderPermission()).resolves.toBe("granted");
    expect(checkPermissions).toHaveBeenCalledOnce();
    expect(requestPermissions).not.toHaveBeenCalled();
  });

  it("times out a permission request that never settles and clears the request guard", async () => {
    vi.useFakeTimers();
    requestPermissions.mockReturnValue(new Promise(() => {}));

    const request = requestReminderPermission();
    const outcome = request.then(
      () => null,
      (error: unknown) => error
    );
    await vi.advanceTimersByTimeAsync(NOTIFICATION_PERMISSION_TIMEOUT_MS);
    await expect(outcome).resolves.toMatchObject({
      message: "Notification permission request timed out",
    });

    requestPermissions.mockResolvedValue({ display: "granted" });
    await expect(requestReminderPermission()).resolves.toBe("granted");
    expect(requestPermissions).toHaveBeenCalledTimes(2);
  });

  it("times out a lock-suspension wrapper that never settles and clears the request guard", async () => {
    vi.useFakeTimers();
    withLockSuspended.mockImplementationOnce(() => new Promise<never>(() => {}));

    const request = requestReminderPermission();
    const outcome = request.then(
      () => null,
      (error: unknown) => error
    );
    await vi.advanceTimersByTimeAsync(NOTIFICATION_PERMISSION_TIMEOUT_MS);
    await expect(outcome).resolves.toMatchObject({
      message: "Notification permission flow timed out",
    });

    withLockSuspended.mockImplementation((operation) => operation());
    requestPermissions.mockResolvedValue({ display: "granted" });
    await expect(requestReminderPermission()).resolves.toBe("granted");
    expect(withLockSuspended).toHaveBeenCalledTimes(2);
  });

  it("clears the request guard after the plugin rejects", async () => {
    requestPermissions.mockRejectedValueOnce(new Error("plugin error"));
    await expect(requestReminderPermission()).rejects.toThrow("plugin error");

    requestPermissions.mockResolvedValue({ display: "granted" });
    await expect(requestReminderPermission()).resolves.toBe("granted");
    expect(requestPermissions).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight request between concurrent callers", async () => {
    let resolveRequest: ((value: { display: string }) => void) | undefined;
    requestPermissions.mockReturnValue(
      new Promise<{ display: string }>((resolve) => {
        resolveRequest = resolve;
      })
    );

    const first = requestReminderPermission();
    const second = requestReminderPermission();
    expect(second).toBe(first);

    await vi.waitFor(() => expect(requestPermissions).toHaveBeenCalledOnce());
    resolveRequest?.({ display: "granted" });
    await expect(Promise.all([first, second])).resolves.toEqual(["granted", "granted"]);
  });

  it("does not claim permission was granted when running outside the native app", async () => {
    isNativePlatform.mockReturnValue(false);

    await expect(requestReminderPermission()).resolves.toBe("web");
    expect(requestPermissions).not.toHaveBeenCalled();
  });
});
