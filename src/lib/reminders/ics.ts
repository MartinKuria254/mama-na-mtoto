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
 */
export function generateIcsCalendar(events: CalendarEvent[]): string {
  const now = new Date().toISOString();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mama na Mtoto//Kenya MOH 216//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const event of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${event.id}@mamanamtoto.ke`);
    lines.push(`DTSTAMP:${formatIcsDateTime(now)}`);
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(event.startDate)}`);
    if (event.endDate) {
      lines.push(`DTEND;VALUE=DATE:${formatIcsDate(event.endDate)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

/**
 * Formats a date to ICS date format (YYYYMMDD).
 */
function formatIcsDate(dateStr: string): string {
  const date = new Date(dateStr);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

/**
 * Formats an ISO datetime to ICS datetime format (YYYYMMDDTHHMMSSZ).
 */
function formatIcsDateTime(isoString: string): string {
  const date = new Date(isoString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const seconds = String(date.getUTCSeconds()).padStart(2, "0");
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * Escapes text for ICS format (backslashes, commas, semicolons, colons, newlines).
 */
function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/:/g, "\\:")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "");
}
