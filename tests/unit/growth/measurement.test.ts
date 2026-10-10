import { describe, it, expect } from "vitest";
import {
  adjustLengthHeight,
  selectHazardTable,
  selectWhzTable,
  sexToTableSex,
} from "@/lib/growth/measurement";

describe("adjustLengthHeight", () => {
  it("does not adjust for child under 24 months measured lying", () => {
    const result = adjustLengthHeight(50, 365, true);
    expect(result.was_adjusted).toBe(false);
    expect(result.adjusted_cm).toBe(50);
    expect(result.mode).toBe("length");
  });

  it("adds 0.7 cm for child under 24 months measured standing", () => {
    const result = adjustLengthHeight(50, 365, false);
    expect(result.was_adjusted).toBe(true);
    expect(result.adjusted_cm).toBe(50.7);
    expect(result.mode).toBe("length");
  });

  it("subtracts 0.7 cm for child 24 months or older measured lying", () => {
    const result = adjustLengthHeight(80, 731, true);
    expect(result.was_adjusted).toBe(true);
    expect(result.adjusted_cm).toBe(79.3);
    expect(result.mode).toBe("height");
  });

  it("does not adjust for child 24 months or older measured standing", () => {
    const result = adjustLengthHeight(80, 731, false);
    expect(result.was_adjusted).toBe(false);
    expect(result.adjusted_cm).toBe(80);
    expect(result.mode).toBe("height");
  });

  it("handles boundary at exactly 24 months (731 days) measured lying", () => {
    const result = adjustLengthHeight(85, 731, true);
    expect(result.was_adjusted).toBe(true);
    expect(result.adjusted_cm).toBe(84.3);
    expect(result.mode).toBe("height");
  });

  it("handles boundary at exactly 24 months (731 days) measured standing", () => {
    const result = adjustLengthHeight(85, 731, false);
    expect(result.was_adjusted).toBe(false);
    expect(result.adjusted_cm).toBe(85);
    expect(result.mode).toBe("height");
  });

  it("handles boundary just before 24 months (730 days) measured standing", () => {
    const result = adjustLengthHeight(85, 730, false);
    expect(result.was_adjusted).toBe(true);
    expect(result.adjusted_cm).toBe(85.7);
    expect(result.mode).toBe("length");
  });
});

describe("selectHazardTable", () => {
  it("always returns lhfa for HAZ", () => {
    expect(selectHazardTable(365, true)).toBe("lhfa");
    expect(selectHazardTable(731, false)).toBe("lhfa");
  });
});

describe("selectWhzTable", () => {
  it("returns wfl for children under 24 months", () => {
    expect(selectWhzTable(365)).toBe("wfl");
    expect(selectWhzTable(730)).toBe("wfl");
  });

  it("returns wfh for children 24 months or older", () => {
    expect(selectWhzTable(731)).toBe("wfh");
    expect(selectWhzTable(1826)).toBe("wfh");
  });

  it("handles boundary at exactly 24 months (731 days)", () => {
    expect(selectWhzTable(731)).toBe("wfh");
  });
});

describe("sexToTableSex", () => {
  it("converts male to boys", () => {
    expect(sexToTableSex("male")).toBe("boys");
  });

  it("converts female to girls", () => {
    expect(sexToTableSex("female")).toBe("girls");
  });
});
