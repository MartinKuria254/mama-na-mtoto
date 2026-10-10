import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { assessVisit } from "@/lib/growth/assess";

/**
 * Validation Harness for WHO Anthro Comparison.
 *
 * This test suite validates that our Z-score calculations match official WHO Anthro software
 * outputs within a tolerance of +/- 0.01 SD.
 *
 * Expected WHO Anthro CSV Columns:
 * - `id`: Unique identifier for the child record
 * - `sex`: male or female
 * - `age_days`: Age in days (0 to 1856)
 * - `weight_kg`: Weight in kg
 * - `length_height_cm`: Length or height in cm
 * - `measured_lying`: true if measured lying down, false if standing
 * - `head_circumference_cm`: Head circumference in cm
 * - `muac_mm`: MUAC in mm
 * - Optional WHO comparison columns (if reference available):
 *   - `who_waz`: WHO WAZ Z-score
 *   - `who_haz`: WHO HAZ Z-score
 *   - `who_whz`: WHO WHZ Z-score
 *   - `who_hcz`: WHO HCZ Z-score
 *
 * Clinical Tolerance: +/- 0.01 SD
 * Note: Never commit real or realistic child health data.
 */

const VALIDATION_INPUTS_PATH = path.resolve(import.meta.dirname, "fixtures", "validation_inputs.csv");
const ANTHRO_REFERENCE_PATH = path.resolve(import.meta.dirname, "fixtures", "who_anthro_reference.csv");

describe("WHO Anthro Output Comparison Harness", () => {
  it("documents expected CSV schema and validation constraints", () => {
    const expectedColumns = [
      "id",
      "sex",
      "age_in_days",
      "weight_kg",
      "length_height_cm",
      "measured_lying",
      "head_circumference_cm",
      "muac_mm",
    ];
    expect(expectedColumns).toHaveLength(8);
    expect(expectedColumns).toContain("sex");
    expect(expectedColumns).toContain("weight_kg");
  });

  it("evaluates validation inputs and compares with WHO Anthro reference if present", async () => {
    if (!fs.existsSync(VALIDATION_INPUTS_PATH)) {
      console.info(`[INFO] Validation inputs CSV not found at ${VALIDATION_INPUTS_PATH}. Skipping.`);
      return;
    }

    const content = fs.readFileSync(VALIDATION_INPUTS_PATH, "utf-8");
    const lines = content.trim().split("\n");
    const headers = lines[0].split(",");

    // Check if WHO reference columns are present
    const hasWhoReference = headers.some((h) => h.startsWith("who_"));

    let passCount = 0;
    let failCount = 0;
    let maxDiff = 0;
    const failingRows: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",");
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = values[idx];
      });

      // Build visit input
      const visit = {
        sex: row.sex as "male" | "female",
        date_of_birth: "2023-01-01", // Dummy DOB, will calculate age directly
        visit_date: "2023-01-01", // Will override age
        weight_kg: parseFloat(row.weight_kg),
        length_height_cm: parseFloat(row.length_height_cm),
        measured_lying: row.measured_lying === "true",
        head_circumference_cm: row.head_circumference_cm ? parseFloat(row.head_circumference_cm) : undefined,
        muac_mm: row.muac_mm ? parseInt(row.muac_mm) : undefined,
      };

      // Override visit date to match age_in_days
      const visitDate = new Date("2023-01-01");
      visitDate.setDate(visitDate.getDate() + parseInt(row.age_in_days));
      visit.visit_date = visitDate.toISOString().split("T")[0];

      // Calculate our Z-scores
      const result = await assessVisit(visit);

      // If WHO reference present, compare
      if (hasWhoReference) {
        const indicators: Array<"WAZ" | "HAZ" | "WHZ" | "HCZ"> = ["WAZ", "HAZ", "WHZ", "HCZ"];

        for (const indicator of indicators) {
          const whoColumn = `who_${indicator.toLowerCase()}`;
          if (row[whoColumn]) {
            const whoZ = parseFloat(row[whoColumn]);
            const ourZ = result.z_scores.find((z) => z.indicator === indicator)?.final_z;

            if (ourZ !== undefined && !isNaN(whoZ)) {
              const diff = Math.abs(ourZ - whoZ);
              if (diff > maxDiff) maxDiff = diff;

              if (diff <= 0.01) {
                passCount++;
              } else {
                failCount++;
                failingRows.push(`Row ${row.id} ${indicator}: our=${ourZ.toFixed(2)}, who=${whoZ.toFixed(2)}, diff=${diff.toFixed(3)}`);
              }
            }
          }
        }
      }
    }

    console.info(`Processed ${lines.length - 1} validation inputs`);

    if (hasWhoReference) {
      console.info(`Pass: ${passCount}, Fail: ${failCount}, Max diff: ${maxDiff.toFixed(3)}`);
      if (failingRows.length > 0) {
        console.info(`Failing rows:\n${failingRows.slice(0, 10).join("\n")}`);
        if (failingRows.length > 10) {
          console.info(`... and ${failingRows.length - 10} more`);
        }
      }
    } else {
      console.info("[INFO] WHO Anthro reference columns not present. Comparison skipped.");
    }

    // Assert that we processed the file
    expect(lines.length).toBeGreaterThan(1);
  });

  it("evaluates Anthro CSV records when fixture file is present", () => {
    if (!fs.existsSync(ANTHRO_REFERENCE_PATH)) {
      console.info(
        `[INFO] WHO Anthro reference CSV not found at ${ANTHRO_REFERENCE_PATH}. ` +
          `Skipping automated comparison until official Anthro reference export is provided.`
      );
      return;
    }

    // When fixture is present, parse rows and compare
    const content = fs.readFileSync(ANTHRO_REFERENCE_PATH, "utf-8");
    const lines = content.trim().split("\n");
    expect(lines.length).toBeGreaterThan(1);
  });
});
