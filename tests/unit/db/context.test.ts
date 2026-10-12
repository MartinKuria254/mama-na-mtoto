import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getDatabaseProvider, resetDatabaseProvider } from "@/lib/db/provider";
import { DatabaseProvider, DatabaseContextProvider, useRepositories } from "@/lib/db/context";

describe("DatabaseProvider and context", () => {
  beforeEach(() => {
    resetDatabaseProvider();
  });

  afterEach(async () => {
    const provider = getDatabaseProvider();
    await provider.close();
    resetDatabaseProvider();
  });

  it("exports DatabaseProvider and alias DatabaseContextProvider", () => {
    expect(DatabaseProvider).toBeDefined();
    expect(DatabaseContextProvider).toBeDefined();
    expect(DatabaseProvider).toBe(DatabaseContextProvider);
    expect(typeof useRepositories).toBe("function");
  });

  it("initializes database provider successfully in non-native / in-memory mode", async () => {
    const provider = getDatabaseProvider();
    expect(provider.getState().status).toBe("loading");

    await provider.initialize(true);

    const state = provider.getState();
    expect(state.status).toBe("ready");
    expect(state.providerType).toBe("in-memory");
    expect(state.schemaVersion).toBeGreaterThan(0);

    const db = provider.getDatabase();
    expect(db.children).toBeDefined();
    expect(db.visits).toBeDefined();
    expect(db.immunizations).toBeDefined();
    expect(db.reminders).toBeDefined();
    expect(db.settings).toBeDefined();
    expect(db.indicatorResults).toBeDefined();
  });

  it("initialization is idempotent across multiple calls", async () => {
    const provider = getDatabaseProvider();
    await provider.initialize(true);
    const db1 = provider.getDatabase();

    // Second call should return immediately without re-initializing
    await provider.initialize(true);
    const db2 = provider.getDatabase();

    expect(db1).toBe(db2);
    expect(provider.getState().status).toBe("ready");
  });
});
