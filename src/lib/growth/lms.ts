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
 * Computes the measurement value at a given SD from L, M, S parameters.
 *
 * For L ≠ 0: SDk = M * (1 + L * S * k)^(1/L)
 * For L = 0: SDk = M * exp(S * k)
 *
 * @param M - Median parameter
 * @param L - Box-Cox power parameter
 * @param S - Coefficient of variation
 * @param k - Number of standard deviations (e.g., -3, -2, 0, 2, 3)
 * @returns The measurement value at SD k
 */
export function computeSdValue(M: number, L: number, S: number, k: number): number {
  if (Math.abs(L) < 1e-7) {
    return M * Math.exp(S * k);
  }
  return M * Math.pow(1 + L * S * k, 1 / L);
}

/**
 * Calculates the WHO tail-adjusted Z-score for values extending beyond +/- 3 SD.
 *
 * The WHO restricts the LMS method to the interval between -3 and +3 SD for weight-based
 * indicators (WAZ, WHZ). Beyond these limits, the standard deviation is fixed to the distance
 * between ±2 SD and ±3 SD to avoid assumptions about extreme tails.
 *
 * Tail adjustment formula:
 * - If Z > 3:  Z_adj = 3 + (y - SD3) / (SD3 - SD2)
 * - If Z < -3: Z_adj = -3 + (y - SD3neg) / (SD2neg - SD3neg)
 *
 * Source: WHO Child Growth Standards: Methods and Development (2006)
 *
 * @param y - The measured value.
 * @param params - The LMS and SD parameters from WHO tables.
 * @returns The tail-adjusted Z-score.
 */
export function calculateAdjustedZScore(y: number, params: LmsParameters): number {
  const { L, M, S } = params;

  // Compute SD values from L, M, S
  const SD3neg = computeSdValue(M, L, S, -3);
  const SD2neg = computeSdValue(M, L, S, -2);
  const SD3 = computeSdValue(M, L, S, 3);
  const SD2 = computeSdValue(M, L, S, 2);

  // Compute raw Z-score
  const rawZ = calculatePureLmsZScore(y, L, M, S);

  // Apply tail adjustment
  if (rawZ > 3) {
    return 3 + (y - SD3) / (SD3 - SD2);
  }

  if (rawZ < -3) {
    return -3 + (y - SD3neg) / (SD2neg - SD3neg);
  }

  // Within ±3 SD, return raw Z
  return rawZ;
}


