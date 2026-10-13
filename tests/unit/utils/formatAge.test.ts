import { describe, it, expect } from "vitest";
import { formatChildAge } from "@/lib/utils/formatAge";

describe("formatChildAge", () => {
  it("formats newborn age correctly", () => {
    const resEn = formatChildAge("2026-05-10", "en", "2026-05-10");
    expect(resEn.displayText).toBe("Born today");
    expect(resEn.ageInDays).toBe(0);

    const resSw = formatChildAge("2026-05-10", "sw", "2026-05-10");
    expect(resSw.displayText).toBe("Amezaliwa leo");
  });

  it("formats days and weeks under 1 month", () => {
    const resEn = formatChildAge("2026-05-01", "en", "2026-05-15");
    expect(resEn.displayText).toBe("2 weeks old");

    const resSw = formatChildAge("2026-05-01", "sw", "2026-05-15");
    expect(resSw.displayText).toBe("Wiki 2");
  });

  it("formats months under 1 year", () => {
    const resEn = formatChildAge("2026-01-01", "en", "2026-05-01");
    expect(resEn.displayText).toBe("3 months old");

    const resSw = formatChildAge("2026-01-01", "sw", "2026-05-01");
    expect(resSw.displayText).toBe("Miezi 3");
  });

  it("formats toddler age with years and months", () => {
    const resEn = formatChildAge("2024-01-01", "en", "2025-04-01");
    expect(resEn.displayText).toContain("1 year");
    expect(resEn.displayText).toContain("months old");

    const resSw = formatChildAge("2024-01-01", "sw", "2025-04-01");
    expect(resSw.displayText).toContain("Mwaka 1");
  });
});
