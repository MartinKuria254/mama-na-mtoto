import { describe, it, expect } from "vitest";
import { calculatePureLmsZScore, calculateAdjustedZScore, computeSdValue } from "@/lib/growth/lms";

describe("computeSdValue", () => {
  it("computes SD value for L = 1 (normal distribution)", () => {
    // For L = 1: SDk = M * (1 + S * k)
    const M = 10;
    const L = 1;
    const S = 0.1;
    expect(computeSdValue(M, L, S, 0)).toBeCloseTo(10, 7); // SD0 = M
    expect(computeSdValue(M, L, S, 1)).toBeCloseTo(11, 7); // SD1 = M * 1.1
    expect(computeSdValue(M, L, S, 2)).toBeCloseTo(12, 7); // SD2 = M * 1.2
    expect(computeSdValue(M, L, S, 3)).toBeCloseTo(13, 7); // SD3 = M * 1.3
  });

  it("computes SD value for L = 0 (log-normal)", () => {
    // For L = 0: SDk = M * exp(S * k)
    const M = 10;
    const L = 0;
    const S = 0.1;
    expect(computeSdValue(M, L, S, 0)).toBeCloseTo(10, 6); // SD0 = M
    expect(computeSdValue(M, L, S, 1)).toBeCloseTo(10 * Math.exp(0.1), 6);
    expect(computeSdValue(M, L, S, -1)).toBeCloseTo(10 * Math.exp(-0.1), 6);
  });

  it("computes SD value for L = 0.5 (square-root transformation)", () => {
    const M = 4;
    const L = 0.5;
    const S = 0.1;
    const SD2 = computeSdValue(M, L, S, 2);
    // SD2 = 4 * (1 + 0.5 * 0.1 * 2)^(1/0.5) = 4 * (1.1)^2 = 4 * 1.21 = 4.84
    expect(SD2).toBeCloseTo(4.84, 6);
  });
});

describe("calculatePureLmsZScore", () => {
  // SYNTHETIC TEST CASES: Hand-calculated values with clear mathematical derivation

  describe("when measurement equals the median (y = M)", () => {
    it("returns 0 regardless of L and S", () => {
      // Synthetic: y = 10, M = 10, L = 1, S = 0.1
      // Z = ((10/10)^1 - 1) / (1 * 0.1) = 0 / 0.1 = 0
      expect(calculatePureLmsZScore(10, 1, 10, 0.1)).toBeCloseTo(0, 7);

      // Synthetic: y = 5.5, M = 5.5, L = 0.35, S = 0.14
      expect(calculatePureLmsZScore(5.5, 0.35, 5.5, 0.14)).toBeCloseTo(0, 7);

      // Synthetic: y = 8.2, M = 8.2, L = 0, S = 0.2
      // Z = ln(8.2 / 8.2) / 0.2 = ln(1) / 0.2 = 0
      expect(calculatePureLmsZScore(8.2, 0, 8.2, 0.2)).toBeCloseTo(0, 7);
    });
  });

  describe("when L = 1 (linear/normal distribution)", () => {
    // Formula reduces to: Z = (y - M) / (M * S)
    // where standard deviation sigma = M * S.
    const M_SYNTHETIC = 10.0;
    const S_SYNTHETIC = 0.1; // sigma = 10 * 0.1 = 1.0

    it("correctly computes positive integer Z-scores", () => {
      // y = 11 => Z = (11 - 10) / 1.0 = +1.0
      expect(calculatePureLmsZScore(11.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(1.0, 7);

      // y = 12 => Z = (12 - 10) / 1.0 = +2.0
      expect(calculatePureLmsZScore(12.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(2.0, 7);

      // y = 13 => Z = (13 - 10) / 1.0 = +3.0
      expect(calculatePureLmsZScore(13.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(3.0, 7);
    });

    it("correctly computes negative integer Z-scores", () => {
      // y = 9 => Z = (9 - 10) / 1.0 = -1.0
      expect(calculatePureLmsZScore(9.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(-1.0, 7);

      // y = 8 => Z = (8 - 10) / 1.0 = -2.0
      expect(calculatePureLmsZScore(8.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(-2.0, 7);

      // y = 7 => Z = (7 - 10) / 1.0 = -3.0
      expect(calculatePureLmsZScore(7.0, 1.0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(-3.0, 7);
    });
  });

  describe("when L = 0 (log-normal distribution)", () => {
    // Formula: Z = ln(y / M) / S
    const M_SYNTHETIC = 10.0;
    const S_SYNTHETIC = 0.2;

    it("correctly computes log-transformed Z-scores", () => {
      // If Z = +1.0 => y = M * e^(S * 1.0) = 10 * e^(0.2) = 12.2140275816
      const y_plus_1 = 10.0 * Math.exp(0.2);
      expect(calculatePureLmsZScore(y_plus_1, 0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(1.0, 6);

      // If Z = -2.0 => y = M * e^(S * -2.0) = 10 * e^(-0.4) = 6.7032004603
      const y_minus_2 = 10.0 * Math.exp(-0.4);
      expect(calculatePureLmsZScore(y_minus_2, 0, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(-2.0, 6);

      // Near-zero L (|L| < 1e-7) triggers the log branch safely
      expect(calculatePureLmsZScore(y_plus_1, 1e-8, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(1.0, 6);
    });
  });

  describe("when L = 0.5 (square-root transformation)", () => {
    // Synthetic parameters: M = 4.0, S = 0.1, L = 0.5
    // Z = ((y / 4)^0.5 - 1) / (0.5 * 0.1) = ((y / 4)^0.5 - 1) / 0.05
    const M_SYNTHETIC = 4.0;
    const L_SYNTHETIC = 0.5;
    const S_SYNTHETIC = 0.1;

    it("calculates accurate square-root power Z-scores", () => {
      // y = 6.25 => (6.25 / 4)^0.5 = 1.25
      // Z = (1.25 - 1) / 0.05 = 0.25 / 0.05 = +5.0
      expect(calculatePureLmsZScore(6.25, L_SYNTHETIC, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(5.0, 7);

      // y = 2.25 => (2.25 / 4)^0.5 = 0.75
      // Z = (0.75 - 1) / 0.05 = -0.25 / 0.05 = -5.0
      expect(calculatePureLmsZScore(2.25, L_SYNTHETIC, M_SYNTHETIC, S_SYNTHETIC)).toBeCloseTo(-5.0, 7);
    });
  });

  describe("validation of input constraints", () => {
    it("throws when measurement y is non-positive", () => {
      expect(() => calculatePureLmsZScore(0, 1, 10, 0.1)).toThrow(/strictly positive/);
      expect(() => calculatePureLmsZScore(-2.5, 1, 10, 0.1)).toThrow(/strictly positive/);
    });

    it("throws when median M is non-positive", () => {
      expect(() => calculatePureLmsZScore(10, 1, 0, 0.1)).toThrow(/strictly positive/);
      expect(() => calculatePureLmsZScore(10, 1, -10, 0.1)).toThrow(/strictly positive/);
    });

    it("throws when coefficient of variation S is non-positive", () => {
      expect(() => calculatePureLmsZScore(10, 1, 10, 0)).toThrow(/strictly positive/);
      expect(() => calculatePureLmsZScore(10, 1, 10, -0.1)).toThrow(/strictly positive/);
    });
  });
});

describe("calculateAdjustedZScore", () => {
  it("returns raw Z when within ±3 SD", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    const y = 11; // Z = +1
    expect(calculateAdjustedZScore(y, params)).toBeCloseTo(1, 7);
  });

  it("applies tail adjustment for Z > 3 (positive tail)", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    // At SD3, y = 13, Z = 3
    // At SD3 + (SD3 - SD2) = 13 + 1 = 14, expected Z = 4
    const y = 14;
    const adjusted = calculateAdjustedZScore(y, params);
    expect(adjusted).toBeCloseTo(4, 7);
  });

  it("applies tail adjustment for Z < -3 (negative tail)", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    // At SD3neg, y = 7, Z = -3
    // At SD3neg - (SD2neg - SD3neg) = 7 - 1 = 6, expected Z = -4
    const y = 6;
    const adjusted = calculateAdjustedZScore(y, params);
    expect(adjusted).toBeCloseTo(-4, 7);
  });

  it("is continuous at Z = 3 boundary", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    const yAtBoundary = 13; // SD3
    const adjusted = calculateAdjustedZScore(yAtBoundary, params);
    expect(adjusted).toBeCloseTo(3, 7);
  });

  it("is continuous at Z = -3 boundary", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    const yAtBoundary = 7; // SD3neg
    const adjusted = calculateAdjustedZScore(yAtBoundary, params);
    expect(adjusted).toBeCloseTo(-3, 7);
  });

  it("works with L = 0 (log-normal distribution)", () => {
    const params = { L: 0, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    // For L = 0, SD3 = M * exp(S * 3) = 10 * exp(0.3) ≈ 13.4986
    // At y = SD3 + (SD3 - SD2), should get Z ≈ 4
    const SD3 = 10 * Math.exp(0.1 * 3);
    const SD2 = 10 * Math.exp(0.1 * 2);
    const y = SD3 + (SD3 - SD2);
    const adjusted = calculateAdjustedZScore(y, params);
    expect(adjusted).toBeCloseTo(4, 6);
  });

  it("produces monotonic increasing Z for increasing y (positive tail)", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    const z13 = calculateAdjustedZScore(13, params);
    const z14 = calculateAdjustedZScore(14, params);
    const z15 = calculateAdjustedZScore(15, params);
    expect(z14).toBeGreaterThan(z13);
    expect(z15).toBeGreaterThan(z14);
  });

  it("produces monotonic decreasing Z for decreasing y (negative tail)", () => {
    const params = { L: 1, M: 10, S: 0.1, SD3neg: 7, SD2neg: 8, SD1neg: 9, SD0: 10, SD1: 11, SD2: 12, SD3: 13 };
    const z7 = calculateAdjustedZScore(7, params);
    const z6 = calculateAdjustedZScore(6, params);
    const z5 = calculateAdjustedZScore(5, params);
    expect(z6).toBeLessThan(z7);
    expect(z5).toBeLessThan(z6);
  });
});
