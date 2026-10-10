/**
 * KEPI Immunization Engine Configuration.
 *
 * CLINICAL GOVERNANCE NOTICE:
 * All configuration values marked as "UNREVIEWED ENGINEERING DEFAULT" must be
 * reviewed and signed off by a licensed Kenyan clinician/pediatrician before
 * clinical production deployment.
 */

/**
 * WHO month definition: 365.25 / 12 = 30.4375 days.
 * Reused from growth engine for consistency.
 */
export const WHO_DAYS_PER_MONTH = 30.4375;

/**
 * WHO year definition: 365.25 days.
 */
export const WHO_DAYS_PER_YEAR = 365.25;

/**
 * Days in a week.
 */
export const DAYS_PER_WEEK = 7;

/**
 * Days in a month for calendar arithmetic (varies 28-31).
 * Use calendar arithmetic, not fixed 30-day months.
 */
export const DAYS_IN_MONTH_MIN = 28;
export const DAYS_IN_MONTH_MAX = 31;

/**
 * UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 *
 * Grace period in days after the recommended age before a dose is considered overdue.
 * This allows for reasonable clinic scheduling delays without triggering overdue status.
 */
export const OVERDUE_GRACE_DAYS = 14;

/**
 * UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 *
 * Reminder lead time in days before the recommended date.
 * Determines when to schedule the notification for an upcoming dose.
 */
export const REMINDER_LEAD_DAYS = 7;

/**
 * UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 *
 * Maximum age in days for OPV_0 birth dose.
 * Per the table: "within the first two weeks of life".
 */
export const OPV_0_MAX_AGE_DAYS = 14;

/**
 * UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 *
 * Maximum age in years for HPV_1 catch-up.
 * Per the table: "extend to 14 years for catch-up".
 */
export const HPV_1_MAX_AGE_YEARS = 14;
