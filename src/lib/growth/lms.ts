/**
 * Pure LMS Growth Calculation and Z-Score Computation.
 *
 * Implements the Box-Cox Power Exponential / LMS Method defined by Cole & Green (1992)
 * and adopted by the World Health Organization (WHO) Child Growth Standards (2006).
 */

export interface LmsParameters {
  /** Box-Cox power transformation (lambda) */
  L: number;
  /** Median of the standard population (mu) */
  M: number;
  /** Coefficient of variation (sigma) */
  S: number;
  /** Standard deviation (optional, present in normal distribution indicators like HCFA and LHFA where L=1) */
  SD?: number | null;
  /** Reference standard deviation columns for tails and validation */
  SD3neg?: number;
  SD2neg?: number;
  SD1neg?: number;
  SD0?: number;
  SD1?: number;
  SD2?: number;
  SD3?: number;
}

/**
 * Calculates the pure Box-Cox LMS Z-score for a given measurement y.
 *
 * Mathematical formula:
 * If L !== 0:
 *   Z = ((y / M)^L - 1) / (L * S)
 * If L === 0:
 *   Z = ln(y / M) / S
 *
 * Note: This computes the pure unadjusted Z-score.
 * For anthropometric indicators with restricted lower/upper bounds (such as weight-for-age,
 * weight-for-length/height) where |Z| > 3, the WHO defines a modified tail adjustment
 * to account for biological limits. That tail adjustment is handled separately.
 *
 * @param y - The measured value (e.g., weight in kg, height in cm, head circumference in cm). Must be > 0.
 * @param L - Box-Cox power parameter.
 * @param M - Median parameter of the reference distribution. Must be > 0.
 * @param S - Coefficient of variation parameter. Must be > 0.
 * @returns The calculated pure Z-score as a floating point number.
 * @throws Error if any parameter violates positive constraints (y <= 0, M <= 0, S <= 0).
 */
export function calculatePureLmsZScore(y: number, L: number, M: number, S: number): number {
  if (y <= 0) {
    throw new Error(`Measurement y must be strictly positive, received: ${y}`);
  }
  if (M <= 0) {
    throw new Error(`Median parameter M must be strictly positive, received: ${M}`);
  }
  if (S <= 0) {
    throw new Error(`Coefficient of variation S must be strictly positive, received: ${S}`);
  }

  // Cole & Green LMS formula
  // If L is effectively 0 (|L| < 1e-7), use the natural log limit
  if (Math.abs(L) < 1e-7) {
    return Math.log(y / M) / S;
  }

  return (Math.pow(y / M, L) - 1) / (L * S);
}

/**
 * Calculates the WHO tail-adjusted Z-score for values extending beyond +/- 3 SD.
 *
 * @param y - The measured value.
 * @param params - The LMS and SD parameters from WHO tables.
 * @returns The tail-adjusted Z-score.
 * @throws Error("not implemented")
 */
export function calculateAdjustedZScore(_y: number, _params: LmsParameters): number {
  // TODO: Implement WHO tail adjustment formula:
  // If Z > 3:  Z_adj = 3 + (y - SD3) / (SD3 - SD2)
  // If Z < -3: Z_adj = -3 + (y - SD3neg) / (SD2neg - SD3neg)
  throw new Error("not implemented: calculateAdjustedZScore");
}

/**
 * Looks up LMS parameters for an indicator, sex, and key (age in days or length/height in cm).
 *
 * @throws Error("not implemented")
 */
export function lookupLms(
  _indicator: "wfa" | "hcfa" | "lhfa" | "wfl" | "wfh",
  _sex: "boys" | "girls",
  _key: number
): LmsParameters {
  // TODO: Implement table lookup with interpolation or nearest-row logic
  throw new Error("not implemented: lookupLms");
}
