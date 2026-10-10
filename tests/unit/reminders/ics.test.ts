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
        description: "Important: Bring vaccination card",
        startDate: "2023-01-15",
      },
    ];

    const ics = generateIcsCalendar(events);
    expect(ics).toContain("SUMMARY:Vaccine\\; Dose 1");
    expect(ics).toContain("DESCRIPTION:Important\\: Bring vaccination card");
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
});
