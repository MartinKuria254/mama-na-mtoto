/**
 * iCalendar (ICS) Calendar Export Generator.
 *
 * Generates RFC 5545 standard `.ics` calendar files so caregivers can add
 * clinic visits and immunization appointments directly to their preferred
 * calendar apps without network calls or third-party cloud sync.
 */

export interface CalendarEvent {
  id: string;
  summary: string;
  description: string;
  startDate: string; // ISO date YYYY-MM-DD
  endDate?: string;
  location?: string;
}

/**
 * Generates an iCalendar RFC 5545 formatted string from a list of events.
 *
 * @param events - List of calendar events.
 * @returns Standard iCalendar string ready for export or saving to .ics.
 * @throws Error("not implemented")
 */
export function generateIcsCalendar(_events: CalendarEvent[]): string {
  // TODO: Format standard VCALENDAR / VEVENT blocks with local UID and timestamps.
  throw new Error("not implemented: generateIcsCalendar");
}
