/**
 * Trend analysis for growth indicators.
 *
 * Analyzes historical visit data to detect concerning trends:
 * - downward_trend: indicator's Z-score falls at each of the last two intervals
 * - weight_not_gained: weight change below threshold across minimum interval
 * - weight_lost: negative weight change
 *
 * UNREVIEWED ENGINEERING DEFAULT: All trend thresholds need clinician review.
 */

import type { Indicator, HistoricalVisit } from "./types";
import { calculateAgeInDays } from "./age";
import { TREND_CONFIG } from "./config";

/**
 * Trend analysis flags per FR5.
 */
export interface TrendFlags {
  /** Whether a downward trend was detected */
  downward_trend: boolean;
  /** Whether weight was not gained across an interval */
  weight_not_gained: boolean;
  /** Whether weight was lost (negative change) */
  weight_lost: boolean;
}

/**
 * Visit with computed Z-scores for trend analysis.
 */
export interface TrendVisit {
  date: string;
  age_days: number;
  weight_kg: number;
  z_scores: Partial<Record<Indicator, number>>;
}

/**
 * Analyzes downward trend for a specific indicator.
 *
 * Downward trend is detected when:
 * - Z-score falls at each of the last two intervals
 * - Total fall exceeds minimum threshold
 *
 * @param visits - Ordered list of visits (oldest to newest)
 * @param indicator - The growth indicator to analyze
 * @returns Whether a downward trend was detected
 */
export function detectDownwardTrend(visits: TrendVisit[], indicator: Indicator): boolean {
  if (visits.length < 3) return false;

  // Get the last 3 visits
  const recentVisits = visits.slice(-3);

  // Check that Z-score falls at each interval
  const firstDrop = recentVisits[1].z_scores[indicator]! < recentVisits[0].z_scores[indicator]!;
  const secondDrop = recentVisits[2].z_scores[indicator]! < recentVisits[1].z_scores[indicator]!;

  if (!firstDrop || !secondDrop) return false;

  // Check total fall exceeds threshold
  const totalFall = recentVisits[0].z_scores[indicator]! - recentVisits[2].z_scores[indicator]!;
  return totalFall >= TREND_CONFIG.MIN_Z_FALL;
}

/**
 * Analyzes weight change across visits.
 *
 * @param visits - Ordered list of visits (oldest to newest)
 * @returns Weight trend flags
 */
export function analyzeWeightTrend(visits: TrendVisit[]): { weight_not_gained: boolean; weight_lost: boolean } {
  if (visits.length < 2) {
    return { weight_not_gained: false, weight_lost: false };
  }

  const recent = visits[visits.length - 1];
  const previous = visits[visits.length - 2];

  const weightChange = recent.weight_kg - previous.weight_kg;
  const daysBetween = recent.age_days - previous.age_days;

  // Check minimum interval to avoid flagging same-day entries
  if (daysBetween < TREND_CONFIG.MIN_INTERVAL_DAYS) {
    return { weight_not_gained: false, weight_lost: false };
  }

  const weightLost = weightChange < 0;
  const weightNotGained = weightChange <= TREND_CONFIG.MIN_WEIGHT_GAIN_KG;

  return { weight_not_gained: weightNotGained, weight_lost: weightLost };
}

/**
 * Performs complete trend analysis.
 *
 * @param visits - Ordered list of visits (oldest to newest)
 * @param indicators - Which indicators to analyze for downward trend
 * @returns Trend flags
 */
export function analyzeTrends(visits: TrendVisit[], indicators: Indicator[] = ["WAZ", "HAZ", "WHZ"]): TrendFlags {
  const downwardTrendDetected = indicators.some((indicator) => detectDownwardTrend(visits, indicator));
  const weightTrend = analyzeWeightTrend(visits);

  return {
    downward_trend: downwardTrendDetected,
    weight_not_gained: weightTrend.weight_not_gained,
    weight_lost: weightTrend.weight_lost,
  };
}

/**
 * Converts HistoricalVisit to TrendVisit.
 *
 * @param historicalVisits - Historical visits with optional previous Z-scores
 * @returns Trend visits for analysis
 */
export function toTrendVisits(historicalVisits: HistoricalVisit[]): TrendVisit[] {
  return historicalVisits.map((visit) => ({
    date: visit.visit_date,
    age_days: calculateAgeInDays(visit.date_of_birth, visit.visit_date),
    weight_kg: visit.weight_kg,
    z_scores: visit.previous_z_scores || {},
  }));
}
