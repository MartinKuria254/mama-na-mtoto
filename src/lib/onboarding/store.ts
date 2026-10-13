/**
 * Onboarding State Persistence.
 *
 * Tracks whether the caregiver has completed the first-run flow.
 * Stores only a boolean flag and the chosen locale — no personal data.
 *
 * Privacy: Only non-sensitive preference flags are written here.
 * Do not store any caregiver names, child names, or health data.
 *
 * Storage: localStorage is intentionally used for these preferences because:
 * - Android Auto Backup is disabled in the manifest (per project rules).
 * - These are cosmetic preferences, not protected health information.
 * - SQLite is not available until after onboarding completes.
 */

const ONBOARDING_COMPLETE_KEY = "mnm_onboarding_complete";
const LOCALE_KEY = "mnm_locale";
const NOTIFICATIONS_KEY = "mnm_notifications_requested";

/**
 * Returns true if the caregiver has already completed first-run onboarding.
 */
export function isOnboardingComplete(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(ONBOARDING_COMPLETE_KEY) === "1";
}

/**
 * Marks onboarding as complete. Called at the end of the wizard.
 */
export function markOnboardingComplete(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ONBOARDING_COMPLETE_KEY, "1");
}

/**
 * Returns the persisted locale preference, or null if not yet set.
 */
export function getPersistedLocale(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(LOCALE_KEY);
}

/**
 * Persists the locale preference chosen during onboarding.
 * Only "en" or "sw" are valid values.
 */
export function persistLocale(locale: "en" | "sw"): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCALE_KEY, locale);
}

/**
 * Returns true if notification permissions have already been requested.
 * Used to prevent re-prompting on every launch.
 */
export function haveNotificationsBeenRequested(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(NOTIFICATIONS_KEY) === "1";
}

/**
 * Records that the notification permission request was shown.
 */
export function markNotificationsRequested(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(NOTIFICATIONS_KEY, "1");
}

/**
 * Resets all onboarding flags. Used in tests or full data wipe flows.
 */
export function resetOnboarding(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ONBOARDING_COMPLETE_KEY);
  localStorage.removeItem(LOCALE_KEY);
  localStorage.removeItem(NOTIFICATIONS_KEY);
}
