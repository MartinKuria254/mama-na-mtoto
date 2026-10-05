import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

/**
 * Data Integrity Spot-Check Test.
 *
 * Verifies that the versioned JSON tables in src/data/who/ match the raw WHO Excel tables
 * in data-source/who/ exactly.
 *
 * Requirements:
 * - If data-source/who/ is absent (e.g. in CI or git clones), skip with an informative message.
 * - When present, spot-checks rows (e.g. first, middle, last) across all indicators.
 * - Never invents or alters any WHO values.
 */

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");
const SOURCE_DIR = path.join(PROJECT_ROOT, "data-source", "who");
const JSON_DIR = path.join(PROJECT_ROOT, "src", "data", "who");

describe("WHO Converted Data Integrity Test", () => {
  const isSourcePresent =
    fs.existsSync(SOURCE_DIR) &&
    fs.existsSync(path.join(SOURCE_DIR, "weight-for-age", "wfa_boys_0-to-13-weeks_zscores.xlsx"));

  it("checks whether raw source Excel directory is available or skips cleanly", () => {
    if (!isSourcePresent) {
      console.info(
        "[SKIP] data-source/who/ Excel files not present. Skipping raw Excel comparison in CI/offline environment."
      );
      expect(true).toBe(true);
      return;
    }
    expect(fs.existsSync(SOURCE_DIR)).toBe(true);
  });

  const runIfSourcePresent = isSourcePresent ? it : it.skip;

  runIfSourcePresent("spot-checks WFA boys week 0 and week 13 against raw Excel", async () => {
    const jsonPath = path.join(JSON_DIR, "wfa_boys.json");
    expect(fs.existsSync(jsonPath)).toBe(true);
    const table = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));

    const excelPath = path.join(SOURCE_DIR, "weight-for-age", "wfa_boys_0-to-13-weeks_zscores.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(excelPath);
    const sheet = workbook.worksheets[0];

    // Row 2 is Week 0: [Week, L, M, S, SD3neg, SD2neg, SD1neg, SD0, SD1, SD2, SD3]
    const r0 = sheet.getRow(2);
    const jsonWeek0 = table.rows.find((r: { key: number }) => r.key === 0);
    expect(jsonWeek0).toBeDefined();
    expect(jsonWeek0.L).toBeCloseTo(Number(r0.getCell(2).value), 6);
    expect(jsonWeek0.M).toBeCloseTo(Number(r0.getCell(3).value), 6);
    expect(jsonWeek0.S).toBeCloseTo(Number(r0.getCell(4).value), 6);
    expect(jsonWeek0.SD0).toBeCloseTo(Number(r0.getCell(8).value), 6);

    // Row 15 is Week 13 (Day 91)
    const r13 = sheet.getRow(15);
    const jsonWeek13 = table.rows.find((r: { key: number }) => r.key === 91);
    expect(jsonWeek13).toBeDefined();
    expect(jsonWeek13.L).toBeCloseTo(Number(r13.getCell(2).value), 6);
    expect(jsonWeek13.M).toBeCloseTo(Number(r13.getCell(3).value), 6);
    expect(jsonWeek13.S).toBeCloseTo(Number(r13.getCell(4).value), 6);
  });

  runIfSourcePresent("spot-checks HCFA girls month 60 against raw Excel", async () => {
    const jsonPath = path.join(JSON_DIR, "hcfa_girls.json");
    expect(fs.existsSync(jsonPath)).toBe(true);
    const table = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));

    const excelPath = path.join(SOURCE_DIR, "headcircumference-for-age", "hcfa-girls-0-5-zscores.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(excelPath);
    const sheet = workbook.worksheets[0];

    // Month 60 is at row 62 (key = 1826 days)
    const r60 = sheet.getRow(62);
    const jsonMonth60 = table.rows.find((r: { key: number }) => r.key === 1826);
    expect(jsonMonth60).toBeDefined();
    expect(jsonMonth60.L).toBeCloseTo(Number(r60.getCell(2).value), 6);
    expect(jsonMonth60.M).toBeCloseTo(Number(r60.getCell(3).value), 6);
    expect(jsonMonth60.S).toBeCloseTo(Number(r60.getCell(4).value), 6);
    expect(jsonMonth60.SD).toBeCloseTo(Number(r60.getCell(5).value), 6);
  });

  runIfSourcePresent("spot-checks WFL boys 45.0 cm and 110.0 cm against raw Excel", async () => {
    const jsonPath = path.join(JSON_DIR, "wfl_boys.json");
    expect(fs.existsSync(jsonPath)).toBe(true);
    const table = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));

    const excelPath = path.join(SOURCE_DIR, "weight-for-lenghtheight", "wfl_boys_0-to-2-years_zscores.xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(excelPath);
    const sheet = workbook.worksheets[0];

    // First row: Length 45.0 cm
    const rFirst = sheet.getRow(2);
    const jsonFirst = table.rows[0];
    expect(jsonFirst.key).toBe(45.0);
    expect(jsonFirst.L).toBeCloseTo(Number(rFirst.getCell(2).value), 6);
    expect(jsonFirst.M).toBeCloseTo(Number(rFirst.getCell(3).value), 6);

    // Last row: Length 110.0 cm
    const rLast = sheet.getRow(132);
    const jsonLast = table.rows[table.rows.length - 1];
    expect(jsonLast.key).toBe(110.0);
    expect(jsonLast.L).toBeCloseTo(Number(rLast.getCell(2).value), 6);
    expect(jsonLast.M).toBeCloseTo(Number(rLast.getCell(3).value), 6);
  });
});
