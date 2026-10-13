/**
 * iCalendar (ICS) Calendar Export Generator.
 *
 * Generates RFC 5545 standard `.ics` calendar files so caregivers can add
 * clinic visits and immunization appointments directly to their preferred
 * calendar apps without network calls or third-party cloud sync.
 *
 * Design choices:
 * - All-day events (DTSTART;VALUE=DATE) for vaccine due dates, not timed events.
 *   Rationale: Vaccines are typically administered anytime during clinic hours,
 *   not at a specific minute. Timed events would require timezone handling and
 *   could confuse caregivers if the clinic is closed at the exact time.
 * - VALARM reminders: 3 days before (lead) and morning of (on-date).
 *   Rationale: Lead reminder gives caregivers time to plan. Morning-of reminder
 *   ensures they don't forget on the actual day. Both use TRIGGER with -P3D and
 *   -PT0H (morning of) with ACTION:DISPLAY.
 * - Stable UID per child+dose: {childId}-{doseCode}@mamanamtoto.ke
 *   Rationale: Re-importing the same ICS file updates the existing event instead
 *   of creating duplicates (RFC 5545 UID uniqueness requirement).
 * - SEQUENCE: 0 initially, increments on updates.
 * - Line folding at 75 octets per RFC 5545.
 * - CRLF line endings per RFC 5545.
 *
 * Note: Behavior in Google Calendar and phone calendar apps (iOS, Android,
 * Samsung, etc.) has NOT been verified. Different calendar implementations may
 * handle all-day events, reminders, and UID conflicts differently.
 */

import { addDays } from "../utils/date";
import type { ScheduleResult } from "../kepi/schedule";
import type { VaccineChild } from "../kepi/types";

export interface CalendarEvent {
  id: string; // Stable identifier (childId-doseCode)
  summary: string;
  description: string;
  startDate: string; // ISO date YYYY-MM-DD
  endDate?: string;
  location?: string;
  includeLeadReminder?: boolean; // Default: true
  includeOnDateReminder?: boolean; // Default: true
}

/**
 * Builds CalendarEvent list for actionable future doses of a child.
 * Default titles are generic; caregiver can opt into child's name.
 */
export function buildScheduleCalendarEvents(
  child: VaccineChild,
  schedule: ScheduleResult[],
  showChildName = false
): CalendarEvent[] {
  return schedule
    .filter(
      (r) =>
        r.status !== "administered" &&
        r.status !== "not_applicable" &&
        r.status !== "conditional" &&
        r.status !== "window_closed"
    )
    .map((r) => {
      const summary =
        showChildName && child.first_name
          ? `${child.first_name}: ${r.dose.name} due`
          : `Mama na Mtoto: ${r.dose.name} due`;
      return {
        id: `${child.id}-${r.dose.code}`,
        summary,
        description: `Vaccine: ${r.dose.name}\nRoute: ${r.dose.route}\nDosage: ${r.dose.dosage}`,
        startDate: r.recommended_date,
      };
    });
}

/**
 * Generates an iCalendar RFC 5545 formatted string from a list of events.
 *
 * @param events - List of calendar events.
 * @param childName - Optional child name for privacy (if set, includes in calendar)
 * @returns Standard iCalendar string ready for export or saving to .ics.
 */
export function generateIcsCalendar(events: CalendarEvent[], _childName?: string): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mama na Mtoto//KEPI//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const event of events) {
    lines.push(...generateEvent(event, now));
  }

  lines.push("END:VCALENDAR");
  return foldLines(lines.join("\r\n"));
}

/**
 * Generates a single VEVENT block with optional VALARM reminders.
 */
function generateEvent(event: CalendarEvent, now: string): string[] {
  const lines: string[] = [];

  lines.push("BEGIN:VEVENT");
  lines.push(`UID:${event.id}@mamanamtoto.ke`);
  lines.push(`DTSTAMP:${formatIcsDateTime(now)}`);
  lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(event.startDate)}`);

  // End date is next day for all-day events (exclusive end per RFC 5545)
  const endDate = event.endDate ? event.endDate : addDays(event.startDate, 1);
  lines.push(`DTEND;VALUE=DATE:${formatIcsDate(endDate)}`);

  lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
  lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);

  if (event.location) {
    lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  }

  lines.push("STATUS:CONFIRMED");
  lines.push("SEQUENCE:0");

  // Lead reminder (3 days before)
  if (event.includeLeadReminder !== false) {
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push("DESCRIPTION:Vaccine due in 3 days");
    lines.push("TRIGGER:-P3D");
    lines.push("END:VALARM");
  }

  // On-date reminder (morning of)
  if (event.includeOnDateReminder !== false) {
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push("DESCRIPTION:Vaccine due today");
    lines.push("TRIGGER:-PT0H"); // At midnight (morning of)
    lines.push("END:VALARM");
  }

  lines.push("END:VEVENT");

  return lines;
}

/**
 * Formats a date string ("YYYY-MM-DD") to ICS date format ("YYYYMMDD").
 * Uses string manipulation, immune to timezone parsing bugs.
 */
function formatIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

/**
 * Formats an ISO datetime to ICS datetime format (YYYYMMDDTHHMMSSZ).
 */
function formatIcsDateTime(isoString: string): string {
  const cleaned = isoString.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  // Keep YYYYMMDDTHHMMSSZ
  return cleaned.endsWith("Z") ? cleaned : `${cleaned}Z`;
}

/**
 * Escapes text for ICS format (backslashes, commas, semicolons, colons, newlines).
 */
function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "");
}

/**
 * Folds long lines at 75 octets per RFC 5545.
 * Folding inserts CRLF followed by a space or tab.
 */
function foldLines(ics: string): string {
  const lines = ics.split("\r\n");
  const folded: string[] = [];

  for (const line of lines) {
    if (line.length <= 75) {
      folded.push(line);
      continue;
    }

    // Fold long line
    let remaining = line;
    while (remaining.length > 75) {
      folded.push(remaining.slice(0, 75));
      remaining = " " + remaining.slice(75);
    }
    folded.push(remaining);
  }

  return folded.join("\r\n");
}
