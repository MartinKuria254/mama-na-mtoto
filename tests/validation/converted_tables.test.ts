import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * CI-safe checks against committed JSON only.
 * Does not read data-source/who/.
 */
const JSON_DIR = path.resolve(import.meta.dirname, "../../src/data/who");

import { computeSdValue } from "@/lib/growth/lms";

const EXPECTED_TABLES: Record<string, { rows: number; lookup: string }> = {
  wfa_boys: { rows: 71, lookup: "age_days" },
  wfa_girls: { rows: 71, lookup: "age_days" },
  hcfa_boys: { rows: 71, lookup: "age_days" },
  hcfa_girls: { rows: 71, lookup: "age_days" },
  lhfa_boys: { rows: 71, lookup: "age_days" },
  lhfa_girls: { rows: 71, lookup: "age_days" },
  wfl_boys: { rows: 131, lookup: "length_cm" },
  wfl_girls: { rows: 131, lookup: "length_cm" },
  wfh_boys: { rows: 111, lookup: "height_cm" },
  wfh_girls: { rows: 111, lookup: "height_cm" },
};

describe("Committed WHO JSON tables", () => {
  it("includes every converted indicator/sex file with expected metadata and row counts", () => {
    for (const [name, expected] of Object.entries(EXPECTED_TABLES)) {
      const filePath = path.join(JSON_DIR, `${name}.json`);
      expect(fs.existsSync(filePath), `missing ${name}.json`).toBe(true);
      const table = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      expect(table.metadata.source).toBe("WHO Child Growth Standards (2006)");
      expect(table.metadata.reference_version).toBe("2006.1");
      expect(table.metadata.lookup_key_type).toBe(expected.lookup);
      expect(table.rows).toHaveLength(expected.rows);
      expect(table.rows[0]).toHaveProperty("L");
      expect(table.rows[0]).toHaveProperty("M");
      expect(table.rows[0]).toHaveProperty("S");
      expect(table.rows[0]).toHaveProperty("SD3neg");
      expect(table.rows[0]).toHaveProperty("SD3");
    }
  });

  it("verifies real-table integrity: SDk values match LMS formula rounded to table precision for all rows", () => {
    for (const name of Object.keys(EXPECTED_TABLES)) {
      const filePath = path.join(JSON_DIR, `${name}.json`);
      const table = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      for (const row of table.rows) {
        const { L, M, S } = row;
        const checks = [
          { k: -3, actual: row.SD3neg, col: "SD3neg" },
          { k: -2, actual: row.SD2neg, col: "SD2neg" },
          { k: -1, actual: row.SD1neg, col: "SD1neg" },
          { k: 0, actual: row.SD0, col: "SD0" },
          { k: 1, actual: row.SD1, col: "SD1" },
          { k: 2, actual: row.SD2, col: "SD2" },
          { k: 3, actual: row.SD3, col: "SD3" },
        ];
        for (const { k, actual, col } of checks) {
          if (actual === undefined || actual === null) continue;
          const computed = computeSdValue(M, L, S, k);
          const rounded = Number(computed.toFixed(1));
          expect(
            rounded,
            `Mismatch in ${name} key=${row.key} column=${col}: actual=${actual}, computed=${computed}, rounded=${rounded}`
          ).toBe(actual);
        }
      }
    }
  });
});
