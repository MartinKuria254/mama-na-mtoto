/**
 * Age calculation utilities.
 *
 * Calculates age in days from date of birth and visit date using date-only arithmetic.
 * Uses Date.UTC to avoid timezone and DST errors.
 */

import type { AgeResult } from "./types";

/**
 * Parses an ISO date string (YYYY-MM-DD) into a UTC timestamp at midnight.
 * This avoids timezone issues by treating the date as UTC.
 */
function parseIsoDateUtc(dateStr: string): number {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid ISO date format: ${dateStr}. Expected YYYY-MM-DD.`);
  }

  const [, year, month, day] = match.map(Number);
  return Date.UTC(year, month - 1, day); // month is 0-indexed in Date.UTC
}

/**
 * Calculates chronological age in days between two ISO date strings.
 *
 * @param dateOfBirth - Child's date of birth (YYYY-MM-DD)
 * @param visitDate - Visit date (YYYY-MM-DD)
 * @returns Age in days (throws if visit is before birth)
 */
export function calculateAgeInDays(dateOfBirth: string, visitDate: string): number {
  const birthMs = parseIsoDateUtc(dateOfBirth);
  const visitMs = parseIsoDateUtc(visitDate);

  if (visitMs < birthMs) {
    throw new Error(
      `Visit date ${visitDate} is before date of birth ${dateOfBirth}. Age cannot be negative.`
    );
  }

  const diffMs = visitMs - birthMs;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  return diffDays;
}

/**
 * Calculates age with preterm correction if applicable.
 *
 * Corrected age = chronological age - (40 - gestational_age_weeks) * 7 days
 * Applied only when gestational age < 37 weeks and child is under MAX_CORRECTION_AGE_DAYS.
 * Result is clamped at 0 to avoid negative ages.
 *
 * @param dateOfBirth - Child's date of birth (YYYY-MM-DD)
 * @param visitDate - Visit date (YYYY-MM-DD)
 * @param gestationalAgeWeeks - Gestational age in weeks at birth (optional)
 * @param maxCorrectionAgeDays - Maximum chronological age to apply correction (default 731 days)
 * @returns AgeResult with chronological and corrected age
 */
export function calculateCorrectedAge(
  dateOfBirth: string,
  visitDate: string,
  gestationalAgeWeeks?: number,
  maxCorrectionAgeDays = 731
): AgeResult {
  const chronologicalAgeDays = calculateAgeInDays(dateOfBirth, visitDate);
  const ga = gestationalAgeWeeks ?? 40; // Default to full term if not provided

  let correctedAgeDays = chronologicalAgeDays;
  let wasCorrected = false;

  // Apply preterm correction if:
  // 1. Gestational age < 37 weeks (preterm)
  // 2. Child is under the maximum correction age (strictly less than)
  if (ga < 37 && chronologicalAgeDays < maxCorrectionAgeDays) {
    const weeksPreterm = 40 - ga;
    const daysPreterm = weeksPreterm * 7;
    correctedAgeDays = chronologicalAgeDays - daysPreterm;
    wasCorrected = true;

    // Clamp at 0 to avoid negative ages
    if (correctedAgeDays < 0) {
      correctedAgeDays = 0;
    }
  }

  return {
    chronological_age_days: chronologicalAgeDays,
    corrected_age_days: correctedAgeDays,
    was_corrected: wasCorrected,
    gestational_age_weeks: ga,
  };
}

/**
 * Validates an ISO date string format (YYYY-MM-DD).
 */
export function isValidIsoDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

/**
 * Checks if a year is a leap year.
 * A year is a leap year if divisible by 4, except for century years which must be divisible by 400.
 */
export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/**
 * Gets the number of days in a month for a given year.
 */
export function daysInMonth(year: number, month: number): number {
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month === 2 && isLeapYear(year)) {
    return 29;
  }
  return monthDays[month - 1];
}
