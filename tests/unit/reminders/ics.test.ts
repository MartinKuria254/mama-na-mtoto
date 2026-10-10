/**
 * Tests for ICS Calendar Export Generator.
 */

import { describe, it, expect } from "vitest";
import { generateIcsCalendar } from "@/lib/reminders/ics";

describe("ICS Calendar Export", () => {
  it("generates valid ICS format for a single event", () => {
    const events = [
      {
        id: "evt-1",
        summary: "BCG Vaccine",
        description: "BCG vaccination appointment",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("END:VEVENT");
    expect(ics).toContain("SUMMARY:BCG Vaccine");
    expect(ics).toContain("DTSTART;VALUE=DATE:20230115");
  });

  it("generates valid ICS format for multiple events", () => {
    const events = [
      {
        id: "evt-1",
        summary: "BCG Vaccine",
        description: "BCG vaccination",
        startDate: "2023-01-15",
      },
      {
        id: "evt-2",
        summary: "OPV 1",
        description: "Oral Polio Vaccine dose 1",
        startDate: "2023-02-12",
      },
    ];

    const ics = generateIcsCalendar(events);

    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
  });

  it("includes end date when provided", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Clinic Visit",
        description: "Regular checkup",
        startDate: "2023-01-15",
        endDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("DTEND;VALUE=DATE:20230115");
  });

  it("includes location when provided", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Clinic Visit",
        description: "Regular checkup",
        startDate: "2023-01-15",
        location: "City Health Center",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("LOCATION:City Health Center");
  });

  it("escapes special characters in text", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Vaccine; Dose 1",
        description: "Important, bring card \\ notes",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("SUMMARY:Vaccine\\; Dose 1");
    expect(ics).toContain("DESCRIPTION:Important\\, bring card \\\\ notes");
  });

  it("escapes newlines in description", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Clinic Visit",
        description: "Line 1\nLine 2",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("DESCRIPTION:Line 1\\nLine 2");
  });

  it("includes required ICS headers", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("VERSION:2.0");
    expect(ics).toContain("PRODID:");
    expect(ics).toContain("CALSCALE:GREGORIAN");
    expect(ics).toContain("METHOD:PUBLISH");
  });

  it("generates unique UIDs for events", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Event 1",
        description: "Description 1",
        startDate: "2023-01-15",
      },
      {
        id: "evt-2",
        summary: "Event 2",
        description: "Description 2",
        startDate: "2023-02-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("UID:evt-1@mamanamtoto.ke");
    expect(ics).toContain("UID:evt-2@mamanamtoto.ke");
  });

  it("includes VALARM reminders for lead and on-date", () => {
    const events = [
      {
        id: "evt-1",
        summary: "BCG Vaccine",
        description: "BCG vaccination",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("ACTION:DISPLAY");
    expect(ics).toContain("TRIGGER:-P3D"); // 3 days before
    expect(ics).toContain("TRIGGER:-PT0H"); // Morning of
    expect(ics).toContain("END:VALARM");
  });

  it("uses CRLF line endings per RFC 5545", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("\r\n");
    // Count CRLF occurrences
    const crlfCount = (ics.match(/\r\n/g) || []).length;
    expect(crlfCount).toBeGreaterThan(0);
  });

  it("folds long lines at 75 octets", () => {
    const longDescription = "A".repeat(100);
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: longDescription,
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    // Check that lines are folded (space continuation character)
    expect(ics).toContain("\r\n ");
  });

  it("uses all-day events (DATE format, not DATETIME)", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("DTSTART;VALUE=DATE:20230115");
    expect(ics).not.toContain("DTSTART;VALUE=DATE-TIME");
  });

  it("sets end date to next day for all-day events", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("DTEND;VALUE=DATE:20230116"); // Next day
  });

  it("can disable lead reminder", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
        includeLeadReminder: false,
      },
    ];

    const ics = generateIcsCalendar(events);
    // Should only have on-date reminder (one VALARM)
    const valarmCount = (ics.match(/BEGIN:VALARM/g) || []).length;
    expect(valarmCount).toBe(1);
  });

  it("can disable on-date reminder", () => {
    const events = [
      {
        id: "evt-1",
        summary: "Test",
        description: "Test",
        startDate: "2023-01-15",
        includeOnDateReminder: false,
      },
    ];

    const ics = generateIcsCalendar(events);
    // Should only have lead reminder (one VALARM)
    const valarmCount = (ics.match(/BEGIN:VALARM/g) || []).length;
    expect(valarmCount).toBe(1);
  });

  it("parses and validates RFC 5545 compliance with node-ical parser", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ical = require("node-ical");
    const events = [
      {
        id: "child1-BCG",
        summary: "Mama na Mtoto: BCG due",
        description: "Vaccine: BCG\nRoute: Intradermal\nDosage: 0.05 ml",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    const parsed = ical.sync.parseICS(ics);

    // Find the VEVENT in the parsed components
    const parsedEvent = Object.values(parsed).find(
      (comp: unknown) => (comp as { type: string }).type === "VEVENT"
    ) as {
      uid: string;
      summary: string;
      description: string;
      datetype: string;
      alarms?: Array<{ type: string; trigger: string }>;
    };

    expect(parsedEvent).toBeDefined();
    expect(parsedEvent.uid).toBe("child1-BCG@mamanamtoto.ke");
    expect(parsedEvent.summary).toBe("Mama na Mtoto: BCG due");
    expect(parsedEvent.description).toContain("Vaccine: BCG");
    expect(parsedEvent.datetype).toBe("date");
    expect(parsedEvent.alarms).toBeDefined();
    expect(parsedEvent.alarms?.length).toBe(2);
  });
});
