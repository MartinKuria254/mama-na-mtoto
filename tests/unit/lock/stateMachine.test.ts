import { describe, it, expect } from "vitest";
import { LockStateMachine } from "@/lib/lock/stateMachine";
import { LockManager } from "@/lib/lock/service";
import { InMemoryLockStorage } from "@/lib/lock/storage";

describe("Lock State Machine & LockManager Lifecycle", () => {
  it("cold start locks when enabled and stays unlocked when disabled", () => {
    const smEnabled = new LockStateMachine();
    smEnabled.init({ isLockEnabled: true });
    expect(smEnabled.snapshot.state).toBe("locked");
    expect(smEnabled.snapshot.isLockEnabled).toBe(true);

    const smDisabled = new LockStateMachine();
    smDisabled.init({ isLockEnabled: false });
    expect(smDisabled.snapshot.state).toBe("unlocked");
    expect(smDisabled.snapshot.isLockEnabled).toBe(false);
  });

  it("handles resume before and after auto-lock delay", () => {
    const sm = new LockStateMachine();
    sm.init({ isLockEnabled: true });
    sm.unlock();
    expect(sm.snapshot.state).toBe("unlocked");

    const t0 = 100_000;
    sm.onPause(t0);

    // Resume after 10s (delay is 30s) -> stays unlocked
    sm.onResume(t0 + 10_000, 30);
    expect(sm.snapshot.state).toBe("unlocked");

    // Pause again and resume after 35s -> locks!
    const t1 = 200_000;
    sm.onPause(t1);
    sm.onResume(t1 + 35_000, 30);
    expect(sm.snapshot.state).toBe("locked");
  });

  it("suspension prevents auto-locking mid-flow and expires by safety timeout", () => {
    const sm = new LockStateMachine();
    sm.init({ isLockEnabled: true });
    sm.unlock();

    const t0 = 100_000;
    sm.suspendLocking("token-share-sheet", t0, 60_000);
    expect(sm.snapshot.state).toBe("locking_suspended");

    // Pause and resume after 40s (longer than 30s delay)
    sm.onPause(t0);
    sm.onResume(t0 + 40_000, 30);
    // Still suspended, must NOT lock!
    expect(sm.snapshot.state).toBe("locking_suspended");

    // Explicit resume
    sm.resumeLocking("token-share-sheet");
    expect(sm.snapshot.state).toBe("unlocked");

    // Now test safety timeout expiration (after 70s > 60s timeout)
    const t2 = 300_000;
    sm.suspendLocking("token-stuck", t2, 60_000);
    sm.onPause(t2);
    sm.onResume(t2 + 70_000, 30);
    // Timeout expired and delay exceeded -> locks!
    expect(sm.snapshot.state).toBe("locked");
  });

  it("unlocks cleanly on successful PIN entry", () => {
    const sm = new LockStateMachine();
    sm.init({ isLockEnabled: true });
    expect(sm.snapshot.state).toBe("locked");

    const ok = sm.unlock();
    expect(ok).toBe(true);
    expect(sm.snapshot.state).toBe("unlocked");
  });

  it("corrupted record fails closed: remains locked and cannot be unlocked", () => {
    const sm = new LockStateMachine();
    sm.init({ isLockEnabled: true, isCorrupted: true });

    expect(sm.snapshot.state).toBe("locked");
    expect(sm.snapshot.isCorrupted).toBe(true);

    const unlockResult = sm.unlock();
    expect(unlockResult).toBe(false);
    expect(sm.snapshot.state).toBe("locked");
  });

  it("LockManager fails closed when storage is corrupted", async () => {
    const storage = new InMemoryLockStorage();
    storage.simulateCorruption(true);

    const manager = new LockManager(storage);
    await manager.initialize();

    expect(manager.isLocked).toBe(true);
    expect(manager.isCorrupted).toBe(true);

    const res = await manager.unlockWithPin("1234");
    expect(res.success).toBe(false);
    expect(res.errorMessage).toContain("corrupted");
  });

  it("biometric failure or cancel falls back safely to PIN without throwing or unlocking", async () => {
    const storage = new InMemoryLockStorage();
    const manager = new LockManager(storage);
    await manager.setPin("6391", true);

    manager.lockManual();
    expect(manager.isLocked).toBe(true);

    // Biometric unlock on non-native platform (or cancelled) returns false
    const bioSuccess = await manager.unlockWithBiometrics();
    expect(bioSuccess).toBe(false);
    // Remains safely locked, awaiting PIN
    expect(manager.isLocked).toBe(true);

    // Fallback to PIN unlocks successfully
    const pinSuccess = await manager.unlockWithPin("6391");
    expect(pinSuccess.success).toBe(true);
    expect(manager.isLocked).toBe(false);
  });
});
