/**
 * Growth Trend and Trajectory Analysis.
 *
 * Analyzes multi-visit anthropometric data to identify growth faltering, flattening,
 * or channel crossing across visits according to MOH 216 guidelines.
 */

export interface GrowthPoint {
  visitDate: string; // ISO date
  ageInDays: number;
  measurement: number;
  zScore: number;
}

export type TrendDirection =
  | "normal_progress" // Parallel to growth curve channels
  | "growth_faltering" // Crossing downward across Z-score lines
  | "stagnant_flattening" // Horizontal curve indicating no gain between visits
  | "rapid_catchup" // Crossing sharply upward
  | "insufficient_data"; // Fewer than two visits available

export interface TrendAnalysisResult {
  direction: TrendDirection;
  zScoreDelta: number;
  timeDeltaDays: number;
  clinicalAlert?: string;
  recommendedAction?: string;
}

/**
 * Evaluates growth trajectory across consecutive clinical visits.
 *
 * @param points - Chronologically ordered list of growth points (minimum 2 points required).
 * @returns TrendAnalysisResult detailing curve behavior and clinical alerts.
 * @throws Error("not implemented")
 */
export function analyzeGrowthTrend(_points: GrowthPoint[]): TrendAnalysisResult {
  // TODO: Implement velocity calculation and percentile curve crossing detection.
  throw new Error("not implemented: analyzeGrowthTrend");
}
