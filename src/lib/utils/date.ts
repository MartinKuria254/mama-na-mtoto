/**
 * Date Utility Functions.
 *
 * Provides date-only arithmetic using UTC-based integer operations to eliminate
 * timezone and daylight saving time errors. All dates are ISO date strings
 * ("YYYY-MM-DD") and operations are calendar-aware (e.g., addMonths clamps
 * to end of month: 31 Aug + 6 months = 28 or 29 Feb).
 */

/**
 * Parses an ISO date string ("YYYY-MM-DD") to a UTC Date object.
 * The resulting Date object represents midnight UTC on that date.
 */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Formats a UTC Date object to an ISO date string ("YYYY-MM-DD").
 */
export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Adds a specified number of days to a date.
 * Uses simple UTC arithmetic.
 *
 * @param dateStr - ISO date string ("YYYY-MM-DD")
 * @param days - Number of days to add (can be negative)
 * @returns ISO date string
 */
export function addDays(dateStr: string, days: number): string {
  const date = parseDate(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDate(date);
}

/**
 * Adds a specified number of weeks to a date.
 * One week = 7 days.
 *
 * @param dateStr - ISO date string ("YYYY-MM-DD")
 * @param weeks - Number of weeks to add (can be negative)
 * @returns ISO date string
 */
export function addWeeks(dateStr: string, weeks: number): string {
  return addDays(dateStr, weeks * 7);
}

/**
 * Adds a specified number of months to a date using CALENDAR arithmetic.
 * End-of-month clamping: if the start date is the last day of the month,
 * the result is the last day of the target month (e.g., 31 Jan + 1 month = 28 Feb).
 *
 * @param dateStr - ISO date string ("YYYY-MM-DD")
 * @param months - Number of months to add (can be negative)
 * @returns ISO date string
 */
export function addMonths(dateStr: string, months: number): string {
  const date = parseDate(dateStr);
  const originalDay = date.getUTCDate();
  const originalMonth = date.getUTCMonth();
  const originalYear = date.getUTCFullYear();

  // Check if original date is the last day of the month
  const daysInOriginalMonth = new Date(Date.UTC(originalYear, originalMonth + 1, 0)).getUTCDate();
  const isLastDay = originalDay === daysInOriginalMonth;

  // Calculate target month and year
  const totalMonths = originalYear * 12 + originalMonth + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  // Calculate days in target month
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();

  // If original was last day AND it was day 31 (not just 30 in a 30-day month),
  // clamp to last day of target month
  if (isLastDay && originalDay === 31) {
    return formatDate(new Date(Date.UTC(targetYear, targetMonth, daysInTargetMonth)));
  }

  // Otherwise, clamp to target month's max if original day exceeds it
  const targetDay = Math.min(originalDay, daysInTargetMonth);
  return formatDate(new Date(Date.UTC(targetYear, targetMonth, targetDay)));
}

/**
 * Adds a specified number of years to a date using CALENDAR arithmetic.
 * Handles leap years: 29 Feb + 1 year = 28 Feb in non-leap year.
 *
 * @param dateStr - ISO date string ("YYYY-MM-DD")
 * @param years - Number of years to add (can be negative)
 * @returns ISO date string
 */
export function addYears(dateStr: string, years: number): string {
  const date = parseDate(dateStr);
  const originalDay = date.getUTCDate();
  const originalMonth = date.getUTCMonth();

  // Add years
  const newYear = date.getUTCFullYear() + years;

  // Handle Feb 29 in non-leap year
  if (originalMonth === 1 && originalDay === 29) {
    // Check if the new year is a leap year
    const isLeapYear = (newYear % 4 === 0 && newYear % 100 !== 0) || newYear % 400 === 0;
    if (!isLeapYear) {
      // Clamp to Feb 28
      date.setUTCFullYear(newYear);
      date.setUTCMonth(1);
      date.setUTCDate(28);
      return formatDate(date);
    }
  }

  date.setUTCFullYear(newYear);
  return formatDate(date);
}

/**
 * Calculates the difference in days between two dates.
 *
 * @param dateStr1 - ISO date string ("YYYY-MM-DD")
 * @param dateStr2 - ISO date string ("YYYY-MM-DD")
 * @returns Number of days (date2 - date1)
 */
export function diffDays(dateStr1: string, dateStr2: string): number {
  const date1 = parseDate(dateStr1).getTime();
  const date2 = parseDate(dateStr2).getTime();
  return Math.round((date2 - date1) / (1000 * 60 * 60 * 24));
}

/**
 * Calculates the age in days from date of birth to a given date.
 *
 * @param dateOfBirth - ISO date string ("YYYY-MM-DD")
 * @param targetDate - ISO date string ("YYYY-MM-DD")
 * @returns Age in days
 */
export function ageInDays(dateOfBirth: string, targetDate: string): number {
  return diffDays(dateOfBirth, targetDate);
}

/**
 * Converts age in days to age in months using WHO standard (30.4375 days/month).
 *
 * @param days - Age in days
 * @returns Age in months (WHO standard)
 */
export function daysToMonths(days: number): number {
  return days / 30.4375;
}

/**
 * Converts age in days to age in years using WHO standard (365.25 days/year).
 *
 * @param days - Age in days
 * @returns Age in years (WHO standard)
 */
export function daysToYears(days: number): number {
  return days / 365.25;
}

/**
 * Converts age in weeks to days.
 *
 * @param weeks - Age in weeks
 * @returns Age in days
 */
export function weeksToDays(weeks: number): number {
  return weeks * 7;
}

/**
 * Converts age in months to days using WHO standard (30.4375 days/month).
 *
 * @param months - Age in months
 * @returns Age in days
 */
export function monthsToDays(months: number): number {
  return months * 30.4375;
}

/**
 * Converts age in years to days using WHO standard (365.25 days/year).
 *
 * @param years - Age in years
 * @returns Age in days
 */
export function yearsToDays(years: number): number {
  return years * 365.25;
}

export interface DateAgeSpec {
  unit: "days" | "weeks" | "months" | "years";
  value: number;
}

/** Adds a table age specification using calendar (not 30-day) months/years. */
export function addAge(dateStr: string, age: DateAgeSpec): string {
  switch (age.unit) {
    case "days":
      return addDays(dateStr, age.value);
    case "weeks":
      return addWeeks(dateStr, age.value);
    case "months":
      return addMonths(dateStr, age.value);
    case "years":
      return addYears(dateStr, age.value);
  }
}

export function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}
