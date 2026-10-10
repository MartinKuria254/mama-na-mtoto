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
  {
    id: 2,
    name: "002_add_vaccine_area_flags",
    sql: `
ALTER TABLE children ADD COLUMN malaria_vaccine_area TEXT NOT NULL DEFAULT 'unknown' CHECK(malaria_vaccine_area IN ('yes', 'no', 'unknown'));
ALTER TABLE children ADD COLUMN yellow_fever_area TEXT NOT NULL DEFAULT 'unknown' CHECK(yellow_fever_area IN ('yes', 'no', 'unknown'));
    `.trim(),
  },
];
