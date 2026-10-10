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

export interface VaccineDoseDefinition {
  code: string;
  name: string;
  dose_number: number;
  route?: string;
  site?: string;
  min_interval_days_from_previous?: number;
  sex_applicability?: "male" | "female" | "both";
  condition?: null | "malaria_area" | "yellow_fever_area" | "outbreak_or_hiv";
}

export interface MilestoneDefinition {
  milestone_id: string;
  target_age_label: string;
  target_age_days_min: number;
  target_age_days_optimal: number;
  target_age_days_max: number;
  vaccines: VaccineDoseDefinition[];
}

export interface KepiSchedule {
  version: string;
  country: string;
  authority: string;
  milestones: MilestoneDefinition[];
}

/**
 * Loads the current KEPI immunization schedule configuration.
 *
 * @returns KepiSchedule configuration.
 */
export function getKepiSchedule(): KepiSchedule {
  return kepiData as unknown as KepiSchedule;
}

/**
 * Retrieves the recommended milestone for a child at a given age in days.
 *
 * @param ageInDays - Child's chronological age in days.
 * @returns The matching or upcoming MilestoneDefinition.
 * @throws Error("not implemented")
 */
export function getRecommendedMilestoneForAge(_ageInDays: number): MilestoneDefinition {
  // TODO: Implement age-matching logic against milestone intervals.
  throw new Error("not implemented: getRecommendedMilestoneForAge");
}
