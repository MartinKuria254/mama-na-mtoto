"use client";

/**
 * Database React Context and Hook.
 *
 * Provides { status, repositories, error } to every client component.
 * Initialization runs once at app start (guarded against StrictMode double-run and hot reload).
 * On native Android: SQLite with encryption.
 * On web / CI: in-memory repositories.
 *
 * Usage:
 *   import { useRepositories } from "@/lib/db/context";
 *   const { status, repositories, error } = useRepositories();
 *
 * Privacy: This file MUST NOT log any row data, names, dates of birth, or measurements.
 * Only counts, table names, and schema versions may appear in log output.
 */

import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import type { Database } from "./repositories";
import type { DatabaseProviderState } from "./provider";
import { getDatabaseProvider } from "./provider";

export interface RepositoriesState {
  status: "loading" | "ready" | "error";
  repositories: Database | null;
  providerType: "sqlite" | "in-memory";
  schemaVersion: number;
  encryptionEnabled: boolean;
  error: string | undefined;
}

const INITIAL_STATE: RepositoriesState = {
  status: "loading",
  repositories: null,
  providerType: "in-memory",
  schemaVersion: 0,
  encryptionEnabled: false,
  error: undefined,
};

const RepositoriesContext = createContext<RepositoriesState>(INITIAL_STATE);

/**
 * DatabaseProvider — wrap the top-level layout with this once.
 * Initializes the database on mount and updates context when ready.
 */
export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RepositoriesState>(INITIAL_STATE);
  // Guard against React StrictMode double-mount (two invocations in dev)
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const provider = getDatabaseProvider();

    provider
      .initialize()
      .then(() => {
        const providerState: DatabaseProviderState = provider.getState();
        setState({
          status: "ready",
          repositories: provider.getDatabase(),
          providerType: providerState.providerType,
          schemaVersion: providerState.schemaVersion,
          encryptionEnabled: providerState.encryptionEnabled,
          error: undefined,
        });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        setState({
          status: "error",
          repositories: null,
          providerType: "in-memory",
          schemaVersion: 0,
          encryptionEnabled: false,
          // Sanitise: only report error type/code, never personal data
          error: `Database initialization failed: ${message}`,
        });
      });
  }, []);

  return (
    <RepositoriesContext.Provider value={state}>{children}</RepositoriesContext.Provider>
  );
}

/**
 * Hook that returns the current database state and repositories.
 *
 * @example
 *   const { status, repositories } = useRepositories();
 *   if (status !== 'ready' || !repositories) return <Loading />;
 *   const children = await repositories.children.findAll();
 */
export function useRepositories(): RepositoriesState {
  return useContext(RepositoriesContext);
}

export const DatabaseContextProvider = DatabaseProvider;

