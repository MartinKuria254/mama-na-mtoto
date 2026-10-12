/**
 * SqlDriver Abstraction Interface
 *
 * Thin abstraction over SQLite operations to enable testing without a native device.
 * Both Node test driver (for CI) and Capacitor native driver implement this interface.
 *
 * Design principles:
 * - All operations are async for consistency with Capacitor plugin
 * - Foreign keys are enabled on every connection
 * - Transactions are explicit for multi-step operations
 * - Queries use prepared statements with bind values
 * - Errors are typed and privacy-safe (no personal data in error messages)
 */

export interface QueryResult {
  values: unknown[][];
  columns: string[];
}

export interface ExecuteResult {
  changes: number;
  lastId: number | bigint;
}

/**
 * Typed database errors that never include personal data.
 */
export class DbError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DbError";
  }
}

export class DbOpenError extends DbError {
  constructor(message: string) {
    super(message);
    this.name = "DbOpenError";
  }
}

export class MigrationError extends DbError {
  constructor(message: string) {
    super(message);
    this.name = "MigrationError";
  }
}

export class ConstraintError extends DbError {
  constructor(message: string) {
    super(message);
    this.name = "ConstraintError";
  }
}

export class NotFoundError extends DbError {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

/**
 * SqlDriver interface for SQLite operations.
 *
 * All implementations must:
 * - Enable foreign keys on open
 * - Support transactions with rollback on error
 * - Use prepared statements with bind values for queries
 * - Return typed errors without personal data
 */
export interface SqlDriver {
  /**
   * Opens the database connection.
   * Must enable foreign keys (PRAGMA foreign_keys = ON).
   *
   * @throws DbOpenError if the database cannot be opened
   */
  open(): Promise<void>;

  /**
   * Closes the database connection.
   * Safe to call multiple times (idempotent).
   */
  close(): Promise<void>;

  /**
   * Executes SQL statements that do not return rows.
   * Used for DDL (CREATE, ALTER, DROP) and transaction control.
   *
   * @param sql - SQL statement(s) to execute
   * @throws DbError on execution failure
   */
  execute(sql: string): Promise<ExecuteResult>;

  /**
   * Executes a parameterized SQL statement that modifies data.
   * Used for INSERT, UPDATE, DELETE with bind values.
   *
   * @param sql - SQL statement with ? placeholders
   * @param params - Bind values for placeholders
   * @returns Number of rows affected and last insert row ID
   * @throws ConstraintError on constraint violation
   * @throws DbError on execution failure
   */
  run(sql: string, params?: unknown[]): Promise<ExecuteResult>;

  /**
   * Executes a parameterized SELECT query.
   *
   * @param sql - SELECT statement with ? placeholders
   * @param params - Bind values for placeholders
   * @returns Query result with values and column names
   * @throws DbError on execution failure
   */
  query(sql: string, params?: unknown[]): Promise<QueryResult>;

  /**
   * Begins a transaction.
   * All subsequent run/execute calls are part of the transaction
   * until commitTransaction() or rollbackTransaction() is called.
   *
   * @throws DbError if a transaction is already active
   */
  beginTransaction(): Promise<void>;

  /**
   * Commits the current transaction.
   *
   * @throws DbError if no transaction is active
   */
  commitTransaction(): Promise<void>;

  /**
   * Rolls back the current transaction.
   * Safe to call even if no transaction is active (no-op).
   */
  rollbackTransaction(): Promise<void>;

  /**
   * Checks if a transaction is currently active.
   */
  isTransactionActive(): Promise<boolean>;
}
