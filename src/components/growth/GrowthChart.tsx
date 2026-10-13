"use client";

/**
 * GrowthChart Component — Interactive, non-clinical parent-friendly growth visualization.
 *
 * Visualizes longitudinal WHO Z-score trajectories with:
 * - Shaded Healthy Growth Zone (between −2 and +2)
 * - Explicit Reference Lines: +2 (Upper Limit), 0 (Ideal Median), −2 (Warning Line), −3 (Critical Alert)
 * - Parent-accessible explanations, plain-language tooltips, and educational legend
 */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
} from "recharts";
import type { Visit, IndicatorResult, Child } from "@/lib/db/schema";
import {
  prepareGrowthChartData,
  CHART_METADATA,
  type ChartIndicator,
  type ChartDataPoint,
} from "@/lib/growth/growthChartData";

export interface GrowthChartProps {
  child: Child;
  visits: Visit[];
  indicatorResults: IndicatorResult[];
  onRecordVisitClick?: () => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDataPoint }>;
}

function ParentTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;

  const data = payload[0].payload;
  const isHealthy = data.parentStatus === "healthy";
  const isWarning = data.parentStatus === "warning";
  const isAlert = data.parentStatus === "alert";

  let statusBadgeClass = "bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200";
  if (isHealthy) {
    statusBadgeClass = "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200";
  } else if (isWarning) {
    statusBadgeClass = "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200";
  } else if (isAlert) {
    statusBadgeClass = "bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200";
  }

  return (
    <div className="bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xl max-w-xs space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
        <span className="font-bold text-zinc-900 dark:text-zinc-50">
          📅 {data.visitDate}
        </span>
        <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
          Age: {data.ageDisplay}
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 dark:text-zinc-400">Measurement:</span>
          <span className="font-bold text-zinc-900 dark:text-zinc-100">
            {data.measurementDisplay}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 dark:text-zinc-400">WHO Z-Score:</span>
          <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
            {data.zScore !== null
              ? data.zScore > 0
                ? `+${data.zScore.toFixed(2)} SD`
                : `${data.zScore.toFixed(2)} SD`
              : "—"}
          </span>
        </div>
      </div>

      <div className={`p-2 rounded-xl text-[11px] font-medium space-y-0.5 ${statusBadgeClass}`}>
        <span className="font-bold block">{data.statusTitle}</span>
        <p className="leading-tight opacity-90">{data.statusDescription}</p>
      </div>
    </div>
  );
}

export function GrowthChart({
  child,
  visits,
  indicatorResults,
  onRecordVisitClick,
}: GrowthChartProps) {
  const { t } = useTranslation();
  const [selectedIndicator, setSelectedIndicator] = useState<ChartIndicator>("wfa");

  const meta = CHART_METADATA[selectedIndicator];
  const chartData = prepareGrowthChartData(
    visits,
    indicatorResults,
    selectedIndicator,
    child.date_of_birth
  );

  return (
    <div
      id="growth-chart-card"
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Growth Progress Charts
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
              WHO 2006
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Visual longitudinal growth trajectory written in plain language for caregivers
          </p>
        </div>

        {onRecordVisitClick && (
          <button
            type="button"
            onClick={onRecordVisitClick}
            className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all self-start sm:self-auto"
          >
            <span>+</span>
            <span>{t("child_detail.record_visit")}</span>
          </button>
        )}
      </div>

      {/* Indicator Selection Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          id="tab-chart-wfa"
          onClick={() => setSelectedIndicator("wfa")}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
            selectedIndicator === "wfa"
              ? "bg-emerald-800 text-white shadow-sm"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          }`}
        >
          ⚖️ Weight-for-Age (WAZ)
        </button>

        <button
          type="button"
          id="tab-chart-haz"
          onClick={() => setSelectedIndicator("haz")}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
            selectedIndicator === "haz"
              ? "bg-emerald-800 text-white shadow-sm"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          }`}
        >
          📏 Height-for-Age (HAZ)
        </button>

        <button
          type="button"
          id="tab-chart-whz"
          onClick={() => setSelectedIndicator("whz")}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
            selectedIndicator === "whz"
              ? "bg-emerald-800 text-white shadow-sm"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          }`}
        >
          🩺 Weight-for-Height (WHZ)
        </button>

        <button
          type="button"
          id="tab-chart-hcz"
          onClick={() => setSelectedIndicator("hcz")}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
            selectedIndicator === "hcz"
              ? "bg-emerald-800 text-white shadow-sm"
              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
          }`}
        >
          🧠 Head Circumference (HCZ)
        </button>
      </div>

      {/* Chart Title and Plain-Language Question */}
      <div className="space-y-1">
        <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          {meta.parentTitle}
        </h3>
        <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
          💬 {meta.parentQuestion}
        </p>
      </div>

      {/* Chart Container */}
      {chartData.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <span className="text-3xl">📊</span>
          <h4 className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
            No Plotted Visits for {meta.parentTitle}
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            Record at least one clinic checkup with this measurement to view your child&apos;s growth trajectory curve.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="w-full h-80 sm:h-96">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 20, right: 30, left: 0, bottom: 20 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e4e4e7"
                  className="dark:stroke-zinc-800"
                />

                <XAxis
                  dataKey="ageDisplay"
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  label={{
                    value: "Child Age",
                    position: "insideBottom",
                    offset: -10,
                    fontSize: 11,
                    fill: "#71717a",
                  }}
                />

                <YAxis
                  domain={[-4, 4]}
                  ticks={[-4, -3, -2, -1, 0, 1, 2, 3, 4]}
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  label={{
                    value: "WHO Z-Score (SD)",
                    angle: -90,
                    position: "insideLeft",
                    offset: 15,
                    fontSize: 11,
                    fill: "#71717a",
                  }}
                />

                {/* Shaded Green Healthy Growth Zone between -2 and +2 */}
                <ReferenceArea
                  y1={-2}
                  y2={2}
                  fill="#10b981"
                  fillOpacity={0.08}
                />

                {/* +2 Reference Line (Upper Limit) */}
                <ReferenceLine
                  y={2}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "+2 Upper Limit",
                    position: "insideTopRight",
                    fill: "#d97706",
                    fontSize: 10,
                    fontWeight: "bold",
                  }}
                />

                {/* 0 Reference Line (Ideal Average / Median) */}
                <ReferenceLine
                  y={0}
                  stroke="#10b981"
                  strokeWidth={1.5}
                  label={{
                    value: "0 Ideal Median",
                    position: "insideRight",
                    fill: "#059669",
                    fontSize: 10,
                    fontWeight: "bold",
                  }}
                />

                {/* −2 Reference Line (Warning / Low Line) */}
                <ReferenceLine
                  y={-2}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "−2 Warning Line",
                    position: "insideBottomRight",
                    fill: "#d97706",
                    fontSize: 10,
                    fontWeight: "bold",
                  }}
                />

                {/* −3 Reference Line (Critical Alert / Severely Low) */}
                <ReferenceLine
                  y={-3}
                  stroke="#ef4444"
                  strokeWidth={2}
                  label={{
                    value: "−3 Critical Alert",
                    position: "insideBottomRight",
                    fill: "#dc2626",
                    fontSize: 10,
                    fontWeight: "bold",
                  }}
                />

                <Tooltip content={<ParentTooltip />} />

                {/* Child Trajectory Curve */}
                <Line
                  type="monotone"
                  dataKey="zScore"
                  stroke="#047857"
                  strokeWidth={3.5}
                  dot={{
                    r: 6,
                    fill: "#047857",
                    stroke: "#ffffff",
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 8,
                    fill: "#10b981",
                    stroke: "#ffffff",
                    strokeWidth: 2,
                  }}
                  name="Child Growth"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Educational Parent Guide */}
          <div
            id="growth-chart-parent-guide"
            className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <span>📖</span>
              <span>How to Read This Growth Chart (Parent Guide)</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
                  🟢 Healthy Growth Zone (−2 to +2)
                </span>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  The green shaded area is where expected, healthy growth tracks. If your child&apos;s dots stay in this zone, they are growing well.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-1">
                <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1">
                  🟡 Warning Line (−2 SD)
                </span>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  Near or below −2 suggests slowing growth or mild undernutrition. Review feeding and porridge portions with your clinic.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 space-y-1">
                <span className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1">
                  🔴 Critical Alert Line (−3 SD)
                </span>
                <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-relaxed">
                  Below −3 indicates severe undernutrition, stunting, or wasting. Take your baby to the nearest health facility for clinical care.
                </p>
              </div>
            </div>

            <div className="pt-1 text-[11px] text-zinc-600 dark:text-zinc-400 font-medium flex items-start gap-1.5">
              <span>💡</span>
              <p>
                <strong>The curve direction matters most:</strong> A curve moving upwards parallel to the reference lines shows healthy progress. If the curve flattens or dips downwards, your child may be faltering even if still inside the green zone.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
