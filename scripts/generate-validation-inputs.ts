/**
 * Validation input generator for WHO Anthro comparison.
 *
 * Generates a deterministic CSV of synthetic child data for WHO Anthro validation.
 * Output format: id, sex, age_in_days, weight_kg, length_height_cm, measured_lying, head_circumference_cm, muac_mm
 *
 * Usage: npx tsx scripts/generate-validation-inputs.ts > tests/validation/fixtures/validation_inputs.csv
 */

import { writeFileSync } from "fs";

/**
 * Synthetic child record for validation.
 */
interface ValidationInput {
  id: string;
  sex: "male" | "female";
  age_in_days: number;
  weight_kg: number;
  length_height_cm: number;
  measured_lying: boolean;
  head_circumference_cm: number;
  muac_mm: number;
}

/**
 * Seeded random number generator for deterministic output.
 */
class SeededRandom {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }

  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  nextFloat(min: number, max: number): number {
    return this.next() * (max - min) + min;
  }
}

/**
 * Generates synthetic measurement values around WHO median curves.
 * Uses simple approximations - this is NOT clinically accurate data.
 */
function generateSyntheticMeasurement(ageDays: number, rng: SeededRandom): {
  weight_kg: number;
  length_height_cm: number;
  head_circumference_cm: number;
  muac_mm: number;
} {
  // Very rough approximations of WHO median curves for synthetic data generation
  // These are NOT accurate WHO values - just for generating realistic-looking inputs

  const ageMonths = ageDays / 30.4375;

  // Weight approximation (kg)
  const weightBase = 3.3 + ageMonths * 0.5;
  const weightVariation = rng.nextFloat(-0.5, 0.5);
  const weight_kg = Math.max(2, Math.min(15, weightBase + weightVariation));

  // Length/height approximation (cm)
  const lengthBase = 50 + ageMonths * 2.5;
  const lengthVariation = rng.nextFloat(-3, 3);
  const length_height_cm = Math.max(40, Math.min(110, lengthBase + lengthVariation));

  // Head circumference approximation (cm)
  const hcBase = 35 + ageMonths * 1;
  const hcVariation = rng.nextFloat(-2, 2);
  const head_circumference_cm = Math.max(25, Math.min(55, hcBase + hcVariation));

  // MUAC approximation (mm)
  const muacBase = 110 + ageMonths * 0.5;
  const muacVariation = rng.nextFloat(-10, 10);
  const muac_mm = Math.max(80, Math.min(180, muacBase + muacVariation));

  return { weight_kg, length_height_cm, head_circumference_cm, muac_mm };
}

/**
 * Generates validation input CSV.
 */
function generateValidationInputs(count: number = 300): ValidationInput[] {
  const rng = new SeededRandom(12345); // Fixed seed for reproducibility
  const inputs: ValidationInput[] = [];

  const ages = [
    0, 7, 14, 30, 60, 90, 91, 122, 365, 730, 731, 1095, 1460, 1826, // Boundary ages
  // Plus random ages
    ...Array.from({ length: count - 15 }, () => rng.nextInt(0, 1826)),
  ];

  for (let i = 0; i < Math.min(count, ages.length); i++) {
    const ageDays = ages[i];
    const sex = rng.nextFloat(0, 1) > 0.5 ? "male" : "female";
    const measured_lying = ageDays < 730; // Lie down under 24 months

    const measurements = generateSyntheticMeasurement(ageDays, rng);

    inputs.push({
      id: `child_${i + 1}`,
      sex,
      age_in_days: ageDays,
      weight_kg: Number(measurements.weight_kg.toFixed(2)),
      length_height_cm: Number(measurements.length_height_cm.toFixed(1)),
      measured_lying,
      head_circumference_cm: Number(measurements.head_circumference_cm.toFixed(1)),
      muac_mm: Math.round(measurements.muac_mm),
    });
  }

  return inputs;
}

/**
 * Converts validation inputs to CSV format.
 */
function inputsToCsv(inputs: ValidationInput[]): string {
  const headers = "id,sex,age_in_days,weight_kg,length_height_cm,measured_lying,head_circumference_cm,muac_mm";
  const rows = inputs.map(
    (input) =>
      `${input.id},${input.sex},${input.age_in_days},${input.weight_kg},${input.length_height_cm},${input.measured_lying},${input.head_circumference_cm},${input.muac_mm}`
  );
  return [headers, ...rows].join("\n");
}

// Generate and output CSV
const inputs = generateValidationInputs(300);
const csv = inputsToCsv(inputs);
console.log(csv);
