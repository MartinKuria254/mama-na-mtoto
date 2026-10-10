/**
 * Runtime validator for src/data/kepi_schedule.json.
 * Complements src/data/kepi_schedule.schema.json.
 */

import type { KepiScheduleData, VaccineDoseDefinition } from "./schedule";

const AGE_UNITS = new Set(["days", "weeks", "months", "years"]);
const SEX = new Set(["male", "female", "both"]);
const CONDITIONS = new Set(["malaria_area", "yellow_fever_area", "outbreak_or_hiv"]);

export const EXPECTED_DOSE_CODES = [
  "BCG",
  "OPV_0",
  "OPV_1",
  "PENTA_1",
  "PCV_1",
  "ROTA_1",
  "OPV_2",
  "PENTA_2",
  "PCV_2",
  "ROTA_2",
  "OPV_3",
  "PENTA_3",
  "PCV_3",
  "IPV_1",
  "ROTA_3",
  "VITA_6M",
  "MR_6M_CONDITIONAL",
  "MAL_1",
  "MAL_2",
  "MR_1",
  "YF_1",
  "MAL_3",
  "VITA_12M",
  "MR_2",
  "VITA_18M",
  "MAL_4",
  "HPV_1",
  "HPV_2",
] as const;

function isAge(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  const age = value as { unit?: unknown; value?: unknown };
  return AGE_UNITS.has(String(age.unit)) && typeof age.value === "number";
}

export function validateKepiSchedule(data: KepiScheduleData): string[] {
  const errors: string[] = [];
  if (data.schedule_version !== "moh-kenya-2023-1") {
    errors.push(`unexpected schedule_version: ${data.schedule_version}`);
  }
  if (data.source?.title !== "TODO: user to add full title of the MoH document") {
    errors.push("source.title must remain the TODO placeholder until the user adds the full MoH title");
  }
  if (!data.source?.table_reference) errors.push("missing source.table_reference");
  if (!Array.isArray(data.transcription_notes) || data.transcription_notes.length === 0) {
    errors.push("missing transcription_notes");
  }
  if (!Array.isArray(data.doses) || data.doses.length !== 28) {
    errors.push(`expected 28 doses, got ${data.doses?.length}`);
  }
  const codes = data.doses.map((d) => d.code);
  if (JSON.stringify(codes) !== JSON.stringify([...EXPECTED_DOSE_CODES])) {
    errors.push("dose codes or order do not match the transcription");
  }
  for (const dose of data.doses) {
    errors.push(...validateDose(dose));
  }
  return errors;
}

function validateDose(dose: VaccineDoseDefinition): string[] {
  const errors: string[] = [];
  const prefix = dose.code ?? "(missing code)";
  const required: (keyof VaccineDoseDefinition)[] = [
    "code",
    "vaccine_group",
    "name",
    "dose_number",
    "contact_number",
    "recommended_age",
    "min_age",
    "sex_applicability",
    "dosage",
    "route",
    "catch_up_allowed",
    "source_note",
  ];
  for (const key of required) {
    if (dose[key] === undefined || dose[key] === "") {
      errors.push(`${prefix}: missing ${key}`);
    }
  }
  if (dose.name_sw !== null) errors.push(`${prefix}: name_sw must be null until human review`);
  if (!isAge(dose.recommended_age)) errors.push(`${prefix}: invalid recommended_age`);
  if (!isAge(dose.min_age)) errors.push(`${prefix}: invalid min_age`);
  if (dose.max_age !== null && !isAge(dose.max_age)) errors.push(`${prefix}: invalid max_age`);
  if (dose.min_interval_after !== null) {
    if (!dose.min_interval_after.dose_code || !isAge(dose.min_interval_after)) {
      errors.push(`${prefix}: invalid min_interval_after`);
    }
  }
  if (!SEX.has(dose.sex_applicability)) errors.push(`${prefix}: invalid sex_applicability`);
  if (dose.condition !== null && !CONDITIONS.has(dose.condition)) {
    errors.push(`${prefix}: invalid condition`);
  }
  if (typeof dose.catch_up_allowed !== "boolean") errors.push(`${prefix}: catch_up_allowed must be boolean`);
  return errors;
}
