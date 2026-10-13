/**
 * KEPI engine configuration.
 *
 * Values marked UNREVIEWED ENGINEERING DEFAULT: needs clinician review
 * are listed in docs/KEPI_ENGINE.md under "Assumptions needing review".
 */

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. */
export const OVERDUE_AFTER_DAYS = 14;

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. Dashboard "due soon" horizon. */
export const DUE_SOON_DAYS = 30;

/**
 * UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 * When true, later doses still get reminders if an earlier dose was never logged
 * (a caregiver may have forgotten to record it). blocked_by remains informational.
 */
export const REMIND_WHEN_PREVIOUS_UNRECORDED = true;

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. Lead reminder before recommended_date. */
export const REMINDER_LEAD_DAYS = 3;

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const IOS_REMINDER_WINDOW_DAYS = 45;

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const ANDROID_REMINDER_WINDOW_DAYS = 180;

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. */
export const NUDGE_INTERVAL_DAYS = 7;

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. */
export const MAX_NUDGES = 2;

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const IOS_MAX_PENDING_NOTIFICATIONS = 64;

// UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
export const ANDROID_MAX_PENDING_NOTIFICATIONS = 128;

/** Backward-compatible iOS defaults used by callers without a platform. */
export const ROLLING_WINDOW_DAYS = IOS_REMINDER_WINDOW_DAYS;
export const MAX_PENDING = IOS_MAX_PENDING_NOTIFICATIONS;

/** UNREVIEWED ENGINEERING DEFAULT: needs clinician review. Local clock time for reminders. */
export const REMINDER_HOUR_LOCAL = 8;
export const REMINDER_MINUTE_LOCAL = 0;

/**
 * Contact 3 and 4 interval, derived from table text "4 weeks after...".
 * Stored on those doses as 28 days. UNREVIEWED ENGINEERING DEFAULT: needs clinician review.
 */
export const CONTACT_3_4_INTERVAL_DAYS = 28;

export const NOTIFICATION_CHANNEL_ID = "mama-na-mtoto-vaccines";
export const NOTIFICATION_CHANNEL_NAME = "Vaccine reminders";

/**
 * Android NotificationCompat visibility: 0 = VISIBILITY_PRIVATE
 * (notification on lock screen, content hidden). See Capacitor Channel.visibility.
 */
export const NOTIFICATION_CHANNEL_VISIBILITY_PRIVATE = 0 as const;

export const ICS_PRODID = "-//Mama na Mtoto//KEPI//EN";
export const ICS_UID_DOMAIN = "mamanamtoto.ke";
