/**
 * KEPI Immunization Schedule Definition and Loader.
 *
 * Implements the Kenya Expanded Programme on Immunization (KEPI) schedule.
 *
 * CLINICAL GOVERNANCE NOTICE:
 * All vaccine codes, schedules, target ages, and dose intervals defined herein
 * MUST BE FORMALLY REVIEWED AND SIGNED OFF by a licensed clinician or pediatrician
 * registered with the Kenya Medical Practitioners and Dentists Council (KMPDC)
 * before production deployment.
 */

import kepiData from "@/data/kepi_schedule.json";

export interface AgeSpecification {
  unit: "days" | "weeks" | "months" | "years";
  value: number;
}

export interface IntervalSpecification {
  dose_code: string;
  unit: "days" | "weeks" | "months" | "years";
  value: number;
}

export interface VaccineDoseDefinition {
  code: string;
  vaccine_group: string;
  name: string;
  name_sw: string | null;
  dose_number: number;
  contact_number: number;
  recommended_age: AgeSpecification;
  min_age: AgeSpecification;
  max_age: AgeSpecification | null;
  min_interval_after: IntervalSpecification | null;
  sex_applicability: "male" | "female" | "both";
  condition: null | "malaria_area" | "yellow_fever_area" | "outbreak_or_hiv";
  dosage: string;
  route: string;
  catch_up_allowed: boolean;
  source_note: string;
}

export interface KepiScheduleData {
  _warning: string;
  schedule_version: string;
  source: {
    title: string;
    table_reference: string;
    authority: string;
    access_date: string;
  };
  transcription_notes: string[];
  doses: VaccineDoseDefinition[];
}

/**
 * Loads the current KEPI immunization schedule configuration.
 *
 * @returns KepiScheduleData configuration.
 */
export function getKepiSchedule(): KepiScheduleData {
  return kepiData as KepiScheduleData;
}
