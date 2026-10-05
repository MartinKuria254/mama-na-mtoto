/**
 * Migration Registry and Runner.
 */

import { INITIAL_SCHEMA_SQL } from "../schema";

export interface Migration {
  id: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    name: "001_initial_schema",
    sql: INITIAL_SCHEMA_SQL,
  },
];
