/**
 * WHO reference table lookup with interpolation.
 *
 * Loads and queries WHO Child Growth Standards tables.
 * Handles interpolation between rows and table selection logic.
 */

import type { LmsParameters } from "./lms";
import { WHO_DAYS_PER_MONTH, LENGTH_HEIGHT_THRESHOLD_DAYS, WHO_REFERENCE_VERSION } from "./config";

/**
 * WHO table row structure (matches converted JSON format).
 */
export interface WhoTableRow {
  key: number; // age in days, or length/height in cm
  L: number;
  M: number;
  S: number;
  SD?: number | null;
  SD3neg: number;
  SD2neg: number;
  SD1neg: number;
  SD0: number;
  SD1: number;
  SD2: number;
  SD3: number;
  source_file?: string;
  source_key?: string | number;
  measurement_type?: "length" | "height";
}

/**
 * WHO table metadata structure.
 */
export interface WhoTableMetadata {
  indicator: string;
  indicator_name: string;
  sex: string;
  source_files: string[];
  source: string;
  lookup_key_type: "age_days" | "length_cm" | "height_cm";
  unit: string;
  reference_version: string;
  age_range_or_measurement_range: string;
  notes?: string;
}

/**
 * Complete WHO table structure.
 */
export interface WhoTable {
  metadata: WhoTableMetadata;
  rows: WhoTableRow[];
}

/**
 * Lookup result with provenance information.
 */
export interface LookupResult {
  lms: LmsParameters;
  was_interpolated: boolean;
  table_id: string;
  lookup_key: number;
  out_of_range: boolean;
}

/**
 * Cache for loaded tables to avoid repeated imports.
 */
const tableCache = new Map<string, WhoTable>();

/**
 * Loads a WHO table by indicator and sex.
 * Uses static import to work with Next.js static export.
 */
async function loadTable(indicator: string, sex: string): Promise<WhoTable> {
  const cacheKey = `${indicator}_${sex}`;
  if (tableCache.has(cacheKey)) {
    return tableCache.get(cacheKey)!;
  }

  // Dynamic import to work with static export
  const tableModule = await import(`@/data/who/${indicator}_${sex}.json`);
  const table = tableModule.default as WhoTable;
  tableCache.set(cacheKey, table);
  return table;
}

/**
 * Linearly interpolates a value between two points.
 */
function interpolate(
  x: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): number {
  if (x1 === x0) return y0;
  const t = (x - x0) / (x1 - x0);
  return y0 + t * (y1 - y0);
}

/**
 * Finds the two rows that bracket a given key.
 * Returns the lower and upper row indices, or null if out of range.
 */
function findBracketingRows(rows: WhoTableRow[], key: number): [number, number] | null {
  if (rows.length === 0) return null;

  // Before first row
  if (key < rows[0].key) return null;

  // After last row
  if (key > rows[rows.length - 1].key) return null;

  // Exact match
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].key === key) return [i, i];
  }

  // Find bracketing rows
  for (let i = 0; i < rows.length - 1; i++) {
    if (rows[i].key < key && rows[i + 1].key > key) {
      return [i, i + 1];
    }
  }

  return null;
}

/**
 * Looks up LMS parameters for an age-based indicator (WAZ, HAZ, HCZ).
 * Handles the 13-week/5-year join and interpolation.
 */
export async function lookupAgeBased(
  indicator: "wfa" | "hcfa" | "lhfa",
  sex: "boys" | "girls",
  ageDays: number
): Promise<LookupResult> {
  const table = await loadTable(indicator, sex);
  const tableId = `${indicator}_${sex}`;

  const bracketing = findBracketingRows(table.rows, ageDays);

  if (bracketing === null) {
    return {
      lms: {} as LmsParameters,
      was_interpolated: false,
      table_id: tableId,
      lookup_key: ageDays,
      out_of_range: true,
    };
  }

  const [lowerIdx, upperIdx] = bracketing;

  // Exact match
  if (lowerIdx === upperIdx) {
    const row = table.rows[lowerIdx];
    return {
      lms: {
        L: row.L,
        M: row.M,
        S: row.S,
        SD: row.SD,
        SD3neg: row.SD3neg,
        SD2neg: row.SD2neg,
        SD1neg: row.SD1neg,
        SD0: row.SD0,
        SD1: row.SD1,
        SD2: row.SD2,
        SD3: row.SD3,
      },
      was_interpolated: false,
      table_id: tableId,
      lookup_key: ageDays,
      out_of_range: false,
    };
  }

  // Interpolate between rows
  const lower = table.rows[lowerIdx];
  const upper = table.rows[upperIdx];

  const lms: LmsParameters = {
    L: interpolate(ageDays, lower.key, upper.key, lower.L, upper.L),
    M: interpolate(ageDays, lower.key, upper.key, lower.M, upper.M),
    S: interpolate(ageDays, lower.key, upper.key, lower.S, upper.S),
    SD: lower.SD !== null
      ? interpolate(ageDays, lower.key, upper.key, lower.SD!, upper.SD!)
      : null,
    SD3neg: interpolate(ageDays, lower.key, upper.key, lower.SD3neg, upper.SD3neg),
    SD2neg: interpolate(ageDays, lower.key, upper.key, lower.SD2neg, upper.SD2neg),
    SD1neg: interpolate(ageDays, lower.key, upper.key, lower.SD1neg, upper.SD1neg),
    SD0: interpolate(ageDays, lower.key, upper.key, lower.SD0, upper.SD0),
    SD1: interpolate(ageDays, lower.key, upper.key, lower.SD1, upper.SD1),
    SD2: interpolate(ageDays, lower.key, upper.key, lower.SD2, upper.SD2),
    SD3: interpolate(ageDays, lower.key, upper.key, lower.SD3, upper.SD3),
  };

  return {
    lms,
    was_interpolated: true,
    table_id: tableId,
    lookup_key: ageDays,
    out_of_range: false,
  };
}

/**
 * Looks up LMS parameters for weight-for-length or weight-for-height.
 * Handles the 0.5 cm grid and interpolation based on config.
 */
export async function lookupWeightForLengthHeight(
  lengthCm: number,
  sex: "boys" | "girls",
  useHeight: boolean // true for WFH, false for WFL
): Promise<LookupResult> {
  const indicator = useHeight ? "wfh" : "wfl";
  const table = await loadTable(indicator, sex);
  const tableId = `${indicator}_${sex}`;

  const bracketing = findBracketingRows(table.rows, lengthCm);

  if (bracketing === null) {
    return {
      lms: {} as LmsParameters,
      was_interpolated: false,
      table_id: tableId,
      lookup_key: lengthCm,
      out_of_range: true,
    };
  }

  const [lowerIdx, upperIdx] = bracketing;

  // Exact match
  if (lowerIdx === upperIdx) {
    const row = table.rows[lowerIdx];
    return {
      lms: {
        L: row.L,
        M: row.M,
        S: row.S,
        SD3neg: row.SD3neg,
        SD2neg: row.SD2neg,
        SD1neg: row.SD1neg,
        SD0: row.SD0,
        SD1: row.SD1,
        SD2: row.SD2,
        SD3: row.SD3,
      },
      was_interpolated: false,
      table_id: tableId,
      lookup_key: lengthCm,
      out_of_range: false,
    };
  }

  // Interpolate between rows
  const lower = table.rows[lowerIdx];
  const upper = table.rows[upperIdx];

  const lms: LmsParameters = {
    L: interpolate(lengthCm, lower.key, upper.key, lower.L, upper.L),
    M: interpolate(lengthCm, lower.key, upper.key, lower.M, upper.M),
    S: interpolate(lengthCm, lower.key, upper.key, lower.S, upper.S),
    SD3neg: interpolate(lengthCm, lower.key, upper.key, lower.SD3neg, upper.SD3neg),
    SD2neg: interpolate(lengthCm, lower.key, upper.key, lower.SD2neg, upper.SD2neg),
    SD1neg: interpolate(lengthCm, lower.key, upper.key, lower.SD1neg, upper.SD1neg),
    SD0: interpolate(lengthCm, lower.key, upper.key, lower.SD0, upper.SD0),
    SD1: interpolate(lengthCm, lower.key, upper.key, lower.SD1, upper.SD1),
    SD2: interpolate(lengthCm, lower.key, upper.key, lower.SD2, upper.SD2),
    SD3: interpolate(lengthCm, lower.key, upper.key, lower.SD3, upper.SD3),
  };

  return {
    lms,
    was_interpolated: true,
    table_id: tableId,
    lookup_key: lengthCm,
    out_of_range: false,
  };
}

/**
 * Clears the table cache (useful for testing).
 */
export function clearTableCache(): void {
  tableCache.clear();
}
