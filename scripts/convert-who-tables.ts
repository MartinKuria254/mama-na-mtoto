import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

export interface WhoTableMetadata {
  indicator: "wfa" | "hcfa" | "lhfa" | "wfl" | "wfh";
  indicator_name: string;
  sex: "boys" | "girls";
  source_files: string[];
  source: "WHO Child Growth Standards (2006)";
  lookup_key_type: "age_days" | "length_cm" | "height_cm";
  unit: "kg" | "cm";
  reference_version: "2006.1";
  age_range_or_measurement_range: string;
  notes?: string;
}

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

export interface WhoTable {
  metadata: WhoTableMetadata;
  rows: WhoTableRow[];
}

interface RawRow {
  keyRaw: number;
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
}

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const SOURCE_DIR = path.join(ROOT_DIR, "data-source", "who");
const OUTPUT_DIR = path.join(ROOT_DIR, "src", "data", "who");

const LMS_FIELDS = ["L", "M", "S", "SD3neg", "SD2neg", "SD1neg", "SD0", "SD1", "SD2", "SD3"] as const;

/**
 * Compares two LMS/SD rows and returns human-readable disagreement lines.
 * Used only to report overlap between WHO source files. Values are copied, never invented.
 */
function describeRowDisagreements(
  label: string,
  leftName: string,
  left: RawRow | undefined,
  rightName: string,
  right: RawRow | undefined
): string[] {
  if (!left || !right) {
    return [
      `${label}: missing comparison row (${leftName}=${left ? "present" : "MISSING"}, ${rightName}=${right ? "present" : "MISSING"})`,
    ];
  }

  const lines: string[] = [];
  for (const field of LMS_FIELDS) {
    if (left[field] !== right[field]) {
      const delta = right[field] - left[field];
      lines.push(
        `${label}: ${field} differs (${leftName}=${left[field]}, ${rightName}=${right[field]}, delta=${delta})`
      );
    }
  }
  if (lines.length === 0) {
    lines.push(`${label}: L/M/S and SD columns are identical`);
  }
  return lines;
}

/**
 * Reads an Excel file and extracts parsed numeric rows.
 */
async function readWhoExcel(filePath: string): Promise<{ filename: string; rows: RawRow[] }> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`WHO source file not found: ${filePath}`);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error(`No worksheet found in file: ${filePath}`);
  }

  const headerRow = worksheet.getRow(1);
  const headerMap: Record<string, number> = {};

  headerRow.eachCell((cell, colNumber) => {
    const val = String(cell.value || "").trim();
    if (val) {
      headerMap[val] = colNumber;
    }
  });

  // Identify key column name (Week, Month, Length, Height)
  const keyColName = Object.keys(headerMap).find((k) =>
    ["Week", "Month", "Length", "Height"].includes(k)
  );

  if (!keyColName) {
    throw new Error(`Could not find key column in ${filePath}. Headers: ${Object.keys(headerMap).join(", ")}`);
  }

  const requiredCols = ["L", "M", "S", "SD3neg", "SD2neg", "SD1neg", "SD0", "SD1", "SD2", "SD3"];
  for (const col of requiredCols) {
    if (!headerMap[col]) {
      // Check for trailing spaces like "M       " in WHO files
      const match = Object.keys(headerMap).find((k) => k.trim() === col);
      if (match) {
        headerMap[col] = headerMap[match];
      } else {
        throw new Error(`Missing required column '${col}' in ${filePath}`);
      }
    }
  }

  const hasSdCol = !!Object.keys(headerMap).find((k) => k.trim() === "SD");
  const sdColNumber = hasSdCol ? headerMap[Object.keys(headerMap).find((k) => k.trim() === "SD")!] : null;

  const rows: RawRow[] = [];

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const keyCell = row.getCell(headerMap[keyColName]);

    // Check if cell is empty
    if (keyCell.value === null || keyCell.value === undefined || keyCell.value === "") {
      continue;
    }

    const parseNum = (colName: string): number => {
      const cell = row.getCell(headerMap[colName]);
      const raw = cell.value;
      const num = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (Number.isNaN(num)) {
        throw new Error(`Invalid numeric value '${raw}' for column '${colName}' at row ${rowNumber} in ${filePath}`);
      }
      return num;
    };

    const keyRaw = parseNum(keyColName);
    const L = parseNum("L");
    const M = parseNum("M");
    const S = parseNum("S");
    const SD = sdColNumber ? Number(row.getCell(sdColNumber).value) : null;
    const SD3neg = parseNum("SD3neg");
    const SD2neg = parseNum("SD2neg");
    const SD1neg = parseNum("SD1neg");
    const SD0 = parseNum("SD0");
    const SD1 = parseNum("SD1");
    const SD2 = parseNum("SD2");
    const SD3 = parseNum("SD3");

    rows.push({
      keyRaw,
      L,
      M,
      S,
      SD: SD !== null && !Number.isNaN(SD) ? SD : null,
      SD3neg,
      SD2neg,
      SD1neg,
      SD0,
      SD1,
      SD2,
      SD3,
    });
  }

  return { filename: path.basename(filePath), rows };
}

/**
 * Validates a table's integrity:
 * 1. Checks row counts > 0
 * 2. Checks no gaps and strictly increasing key column
 * 3. Checks L, M, S are present and numeric
 * 4. Checks monotonic increase of SD columns: SD3neg < SD2neg < SD1neg < SD0 < SD1 < SD2 < SD3
 */
function validateTable(table: WhoTable): void {
  const { metadata, rows } = table;
  if (!rows || rows.length === 0) {
    throw new Error(`Validation failed for ${metadata.indicator}_${metadata.sex}: table is empty`);
  }

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];

    // Check L, M, S
    if (!Number.isFinite(r.L) || !Number.isFinite(r.M) || !Number.isFinite(r.S)) {
      throw new Error(
        `Validation failed for ${metadata.indicator}_${metadata.sex} at row ${i} (key=${r.key}): L/M/S not numeric`
      );
    }

    // Check key strictly increasing
    if (i > 0 && r.key <= rows[i - 1].key) {
      throw new Error(
        `Validation failed for ${metadata.indicator}_${metadata.sex}: non-increasing key at row ${i} (prev=${rows[i - 1].key}, current=${r.key})`
      );
    }

    // Check SD monotonicity
    const sdList = [r.SD3neg, r.SD2neg, r.SD1neg, r.SD0, r.SD1, r.SD2, r.SD3];
    for (let j = 0; j < sdList.length - 1; j++) {
      if (sdList[j] >= sdList[j + 1]) {
        throw new Error(
          `Validation failed for ${metadata.indicator}_${metadata.sex} at key=${r.key}: SD values not monotonically increasing (${sdList[j]} >= ${sdList[j + 1]})`
        );
      }
    }
  }

  // Measurement tables are published every 0.5 cm; fail if a step is missing.
  if (metadata.lookup_key_type === "length_cm" || metadata.lookup_key_type === "height_cm") {
    for (let i = 1; i < rows.length; i++) {
      const step = Number((rows[i].key - rows[i - 1].key).toFixed(4));
      if (step !== 0.5) {
        throw new Error(
          `Validation failed for ${metadata.indicator}_${metadata.sex}: unexpected key gap ${rows[i - 1].key} -> ${rows[i].key} (expected 0.5 cm)`
        );
      }
    }
  }
}

/**
 * Main conversion routine.
 */
export async function convertAllWhoTables(): Promise<{
  tables: Record<string, WhoTable>;
  stats: { name: string; rows: number; sizeBytes: number }[];
}> {
  if (!fs.existsSync(SOURCE_DIR)) {
    throw new Error(`WHO data source directory does not exist: ${SOURCE_DIR}`);
  }

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const results: Record<string, WhoTable> = {};
  const stats: { name: string; rows: number; sizeBytes: number }[] = [];

  const sexes: Array<"boys" | "girls"> = ["boys", "girls"];
  const overlapReport: string[] = [];

  const acfaHint = path.join(SOURCE_DIR, "armcircumference-for-age");
  if (fs.existsSync(acfaHint)) {
    console.warn(
      "Found arm-circumference-for-age source files. They are intentionally NOT converted."
    );
  }

  // 1. Weight-for-Age (WFA)
  // Combines 0-13 weeks (weeks 0..13 -> days 0..91) and 0-5 years (months 4..60 -> days 122..1826)
  for (const sex of sexes) {
    const weekFile = path.join(SOURCE_DIR, "weight-for-age", `wfa_${sex}_0-to-13-weeks_zscores.xlsx`);
    const monthFile = path.join(SOURCE_DIR, "weight-for-age", `wfa_${sex}_0-to-5-years_zscores.xlsx`);

    const weekData = await readWhoExcel(weekFile);
    const monthData = await readWhoExcel(monthFile);

    overlapReport.push(
      ...describeRowDisagreements(
        `WFA ${sex} week 0 vs month 0`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 0),
        monthData.filename,
        monthData.rows.find((r) => r.keyRaw === 0)
      )
    );
    overlapReport.push(
      ...describeRowDisagreements(
        `WFA ${sex} week 13 vs month 3`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 13),
        monthData.filename,
        monthData.rows.find((r) => r.keyRaw === 3)
      )
    );

    const mergedRows: WhoTableRow[] = [];

    // Up to 13 weeks: week * 7 days
    for (const r of weekData.rows) {
      mergedRows.push({
        key: Math.round(r.keyRaw * 7),
        L: r.L,
        M: r.M,
        S: r.S,
        SD3neg: r.SD3neg,
        SD2neg: r.SD2neg,
        SD1neg: r.SD1neg,
        SD0: r.SD0,
        SD1: r.SD1,
        SD2: r.SD2,
        SD3: r.SD3,
        source_file: weekData.filename,
        source_key: `week_${r.keyRaw}`,
      });
    }

    // Older than 13 weeks: month 4 to 60 (Month * 30.4375 days)
    for (const r of monthData.rows) {
      if (r.keyRaw >= 4) {
        mergedRows.push({
          key: Math.round(r.keyRaw * 30.4375),
          L: r.L,
          M: r.M,
          S: r.S,
          SD3neg: r.SD3neg,
          SD2neg: r.SD2neg,
          SD1neg: r.SD1neg,
          SD0: r.SD0,
          SD1: r.SD1,
          SD2: r.SD2,
          SD3: r.SD3,
          source_file: monthData.filename,
          source_key: `month_${r.keyRaw}`,
        });
      }
    }

    const table: WhoTable = {
      metadata: {
        indicator: "wfa",
        indicator_name: "Weight-for-age",
        sex,
        source_files: [weekData.filename, monthData.filename],
        source: "WHO Child Growth Standards (2006)",
        lookup_key_type: "age_days",
        unit: "kg",
        reference_version: "2006.1",
        age_range_or_measurement_range: "0 to 1826 days (birth to 5 years)",
        notes:
          "Days 0 to 91 (weeks 0 to 13) sourced from 13-week table. Days 122 to 1826 (months 4 to 60) sourced from 5-year table.",
      },
      rows: mergedRows,
    };

    validateTable(table);
    results[`wfa_${sex}`] = table;
  }

  // 2. Head Circumference-for-Age (HCFA)
  // Combines 0-13 weeks (weeks 0..13 -> days 0..91) and 0-5 years (months 4..60 -> days 122..1826)
  for (const sex of sexes) {
    const weekFile = path.join(SOURCE_DIR, "headcircumference-for-age", `hcfa-${sex}-0-13-zscores.xlsx`);
    const monthFile = path.join(SOURCE_DIR, "headcircumference-for-age", `hcfa-${sex}-0-5-zscores.xlsx`);

    const weekData = await readWhoExcel(weekFile);
    const monthData = await readWhoExcel(monthFile);

    overlapReport.push(
      ...describeRowDisagreements(
        `HCFA ${sex} week 0 vs month 0`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 0),
        monthData.filename,
        monthData.rows.find((r) => r.keyRaw === 0)
      )
    );
    overlapReport.push(
      ...describeRowDisagreements(
        `HCFA ${sex} week 13 vs month 3`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 13),
        monthData.filename,
        monthData.rows.find((r) => r.keyRaw === 3)
      )
    );

    const mergedRows: WhoTableRow[] = [];

    // Weeks 0 to 13
    for (const r of weekData.rows) {
      mergedRows.push({
        key: Math.round(r.keyRaw * 7),
        L: r.L,
        M: r.M,
        S: r.S,
        SD: r.SD,
        SD3neg: r.SD3neg,
        SD2neg: r.SD2neg,
        SD1neg: r.SD1neg,
        SD0: r.SD0,
        SD1: r.SD1,
        SD2: r.SD2,
        SD3: r.SD3,
        source_file: weekData.filename,
        source_key: `week_${r.keyRaw}`,
      });
    }

    // Months 4 to 60
    for (const r of monthData.rows) {
      if (r.keyRaw >= 4) {
        mergedRows.push({
          key: Math.round(r.keyRaw * 30.4375),
          L: r.L,
          M: r.M,
          S: r.S,
          SD: r.SD,
          SD3neg: r.SD3neg,
          SD2neg: r.SD2neg,
          SD1neg: r.SD1neg,
          SD0: r.SD0,
          SD1: r.SD1,
          SD2: r.SD2,
          SD3: r.SD3,
          source_file: monthData.filename,
          source_key: `month_${r.keyRaw}`,
        });
      }
    }

    const table: WhoTable = {
      metadata: {
        indicator: "hcfa",
        indicator_name: "Head circumference-for-age",
        sex,
        source_files: [weekData.filename, monthData.filename],
        source: "WHO Child Growth Standards (2006)",
        lookup_key_type: "age_days",
        unit: "cm",
        reference_version: "2006.1",
        age_range_or_measurement_range: "0 to 1826 days (birth to 5 years)",
        notes:
          "Days 0 to 91 (weeks 0 to 13) sourced from 13-week table. Days 122 to 1826 (months 4 to 60) sourced from 5-year table.",
      },
      rows: mergedRows,
    };

    validateTable(table);
    results[`hcfa_${sex}`] = table;
  }

  // 3. Length/Height-for-Age (LHFA)
  // Combines 0-13 weeks (weeks 0..13), 0-2 years (months 4..24 length), and 2-5 years (months 25..60 height)
  for (const sex of sexes) {
    const weekFile = path.join(SOURCE_DIR, "lengthheight-for-age", `lhfa_${sex}_0-to-13-weeks_zscores.xlsx`);
    const month2File = path.join(SOURCE_DIR, "lengthheight-for-age", `lhfa_${sex}_0-to-2-years_zscores.xlsx`);
    const month5File = path.join(SOURCE_DIR, "lengthheight-for-age", `lhfa_${sex}_2-to-5-years_zscores.xlsx`);

    const weekData = await readWhoExcel(weekFile);
    const month2Data = await readWhoExcel(month2File);
    const month5Data = await readWhoExcel(month5File);

    overlapReport.push(
      ...describeRowDisagreements(
        `LHFA ${sex} week 0 vs 0-2y month 0`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 0),
        month2Data.filename,
        month2Data.rows.find((r) => r.keyRaw === 0)
      )
    );
    overlapReport.push(
      ...describeRowDisagreements(
        `LHFA ${sex} week 13 vs 0-2y month 3`,
        weekData.filename,
        weekData.rows.find((r) => r.keyRaw === 13),
        month2Data.filename,
        month2Data.rows.find((r) => r.keyRaw === 3)
      )
    );
    overlapReport.push(
      ...describeRowDisagreements(
        `LHFA ${sex} 0-2y month 24 vs 2-5y month 24`,
        month2Data.filename,
        month2Data.rows.find((r) => r.keyRaw === 24),
        month5Data.filename,
        month5Data.rows.find((r) => r.keyRaw === 24)
      )
    );

    const mergedRows: WhoTableRow[] = [];

    // Weeks 0 to 13 (recumbent length)
    for (const r of weekData.rows) {
      mergedRows.push({
        key: Math.round(r.keyRaw * 7),
        L: r.L,
        M: r.M,
        S: r.S,
        SD: r.SD,
        SD3neg: r.SD3neg,
        SD2neg: r.SD2neg,
        SD1neg: r.SD1neg,
        SD0: r.SD0,
        SD1: r.SD1,
        SD2: r.SD2,
        SD3: r.SD3,
        source_file: weekData.filename,
        source_key: `week_${r.keyRaw}`,
        measurement_type: "length",
      });
    }

    // Months 4 to 24 (recumbent length, up to 731 days)
    for (const r of month2Data.rows) {
      if (r.keyRaw >= 4 && r.keyRaw <= 24) {
        mergedRows.push({
          key: Math.round(r.keyRaw * 30.4375),
          L: r.L,
          M: r.M,
          S: r.S,
          SD: r.SD,
          SD3neg: r.SD3neg,
          SD2neg: r.SD2neg,
          SD1neg: r.SD1neg,
          SD0: r.SD0,
          SD1: r.SD1,
          SD2: r.SD2,
          SD3: r.SD3,
          source_file: month2Data.filename,
          source_key: `month_${r.keyRaw}`,
          measurement_type: "length",
        });
      }
    }

    // Months 25 to 60 (standing height, 761 to 1826 days)
    for (const r of month5Data.rows) {
      if (r.keyRaw >= 25) {
        mergedRows.push({
          key: Math.round(r.keyRaw * 30.4375),
          L: r.L,
          M: r.M,
          S: r.S,
          SD: r.SD,
          SD3neg: r.SD3neg,
          SD2neg: r.SD2neg,
          SD1neg: r.SD1neg,
          SD0: r.SD0,
          SD1: r.SD1,
          SD2: r.SD2,
          SD3: r.SD3,
          source_file: month5Data.filename,
          source_key: `month_${r.keyRaw}`,
          measurement_type: "height",
        });
      }
    }

    const table: WhoTable = {
      metadata: {
        indicator: "lhfa",
        indicator_name: "Length/height-for-age",
        sex,
        source_files: [weekData.filename, month2Data.filename, month5Data.filename],
        source: "WHO Child Growth Standards (2006)",
        lookup_key_type: "age_days",
        unit: "cm",
        reference_version: "2006.1",
        age_range_or_measurement_range: "0 to 1826 days (birth to 5 years)",
        notes:
          "Days 0 to 91 (weeks 0 to 13) and days 122 to 731 (months 4 to 24) are recumbent length. Days 761 to 1826 (months 25 to 60) are standing height. Standing height is 0.7 cm less than recumbent length at 24 months.",
      },
      rows: mergedRows,
    };

    validateTable(table);
    results[`lhfa_${sex}`] = table;
  }

  // 4. Weight-for-Length (WFL) - Under 2 years (45.0 to 110.0 cm)
  for (const sex of sexes) {
    const wflFile = path.join(SOURCE_DIR, "weight-for-lenghtheight", `wfl_${sex}_0-to-2-years_zscores.xlsx`);
    const wflData = await readWhoExcel(wflFile);

    const rows: WhoTableRow[] = wflData.rows.map((r) => ({
      key: r.keyRaw,
      L: r.L,
      M: r.M,
      S: r.S,
      SD3neg: r.SD3neg,
      SD2neg: r.SD2neg,
      SD1neg: r.SD1neg,
      SD0: r.SD0,
      SD1: r.SD1,
      SD2: r.SD2,
      SD3: r.SD3,
      source_file: wflData.filename,
      source_key: r.keyRaw,
      measurement_type: "length",
    }));

    const table: WhoTable = {
      metadata: {
        indicator: "wfl",
        indicator_name: "Weight-for-length",
        sex,
        source_files: [wflData.filename],
        source: "WHO Child Growth Standards (2006)",
        lookup_key_type: "length_cm",
        unit: "kg",
        reference_version: "2006.1",
        age_range_or_measurement_range: "45.0 to 110.0 cm (recumbent length, < 2 years)",
        notes:
          "Keyed by recumbent length in cm (0.5 cm increments). Overlaps with weight-for-height between 65.0 cm and 110.0 cm.",
      },
      rows,
    };

    validateTable(table);
    results[`wfl_${sex}`] = table;
  }

  // 5. Weight-for-Height (WFH) - 2 to 5 years (65.0 to 120.0 cm)
  for (const sex of sexes) {
    const wfhFile = path.join(SOURCE_DIR, "weight-for-lenghtheight", `wfh_${sex}_2-to-5-years_zscores.xlsx`);
    const wfhData = await readWhoExcel(wfhFile);

    const rows: WhoTableRow[] = wfhData.rows.map((r) => ({
      key: r.keyRaw,
      L: r.L,
      M: r.M,
      S: r.S,
      SD3neg: r.SD3neg,
      SD2neg: r.SD2neg,
      SD1neg: r.SD1neg,
      SD0: r.SD0,
      SD1: r.SD1,
      SD2: r.SD2,
      SD3: r.SD3,
      source_file: wfhData.filename,
      source_key: r.keyRaw,
      measurement_type: "height",
    }));

    const table: WhoTable = {
      metadata: {
        indicator: "wfh",
        indicator_name: "Weight-for-height",
        sex,
        source_files: [wfhData.filename],
        source: "WHO Child Growth Standards (2006)",
        lookup_key_type: "height_cm",
        unit: "kg",
        reference_version: "2006.1",
        age_range_or_measurement_range: "65.0 to 120.0 cm (standing height, 2 to 5 years)",
        notes:
          "Keyed by standing height in cm (0.5 cm increments). Overlaps with weight-for-length between 65.0 cm and 110.0 cm.",
      },
      rows,
    };

    validateTable(table);
    results[`wfh_${sex}`] = table;
  }

  for (const sex of sexes) {
    const wfl = results[`wfl_${sex}`];
    const wfh = results[`wfh_${sex}`];
    for (const cm of [65, 87.5, 110]) {
      const left = wfl.rows.find((r) => r.key === cm);
      const right = wfh.rows.find((r) => r.key === cm);
      if (!left || !right) {
        overlapReport.push(`WFL/WFH ${sex} at ${cm} cm: missing row in one table`);
        continue;
      }
      if (left.M !== right.M || left.L !== right.L || left.S !== right.S) {
        overlapReport.push(
          `WFL/WFH ${sex} at ${cm} cm: L/M/S differ (WFL L=${left.L} M=${left.M} S=${left.S}; WFH L=${right.L} M=${right.M} S=${right.S})`
        );
      } else {
        overlapReport.push(`WFL/WFH ${sex} at ${cm} cm: L/M/S identical; tables kept separate`);
      }
    }
  }

  console.log("\nWHO source overlap report:");
  for (const line of overlapReport) {
    console.log(`- ${line}`);
  }

  // Write all tables to src/data/who/
  for (const [key, table] of Object.entries(results)) {
    const jsonPath = path.join(OUTPUT_DIR, `${key}.json`);
    const content = JSON.stringify(table, null, 2);
    fs.writeFileSync(jsonPath, content, "utf-8");
    const sizeBytes = Buffer.byteLength(content, "utf-8");
    stats.push({ name: `${key}.json`, rows: table.rows.length, sizeBytes });
  }

  return { tables: results, stats };
}

// When executed directly as script:
if (process.argv[1]?.includes("convert-who-tables")) {
  console.log("Starting WHO tables conversion...");
  convertAllWhoTables()
    .then(({ stats }) => {
      console.log("\nConversion completed successfully! Converted tables summary:");
      console.table(stats);
      const totalBytes = stats.reduce((acc, s) => acc + s.sizeBytes, 0);
      console.log(`\nTotal converted data size: ${(totalBytes / 1024).toFixed(2)} KB across ${stats.length} tables.`);
    })
    .catch((err) => {
      console.error("\nError during WHO conversion:", err);
      process.exit(1);
    });
}
