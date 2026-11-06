import type {
  Child,
  MilestoneAnswer,
  MilestoneCheckpointFlag,
  MilestoneObservation,
} from "../db/schema";
import { calculateCorrectedAgeWithPretermContext } from "../growth/preterm";
import { addDays, addMonths } from "../utils/date";
import { CHECKPOINT_MONTHS, NOT_YET_MENTION_THRESHOLD } from "./config";
import { milestoneCatalog, type MilestoneItem } from "./data";

export interface ChecklistItem extends MilestoneItem {
  answer: MilestoneAnswer | null;
  observedDate?: string | null;
  note?: string | null;
}
export interface ChecklistCheckpoint {
  months: number;
  items: ChecklistItem[];
  yesCount: number;
  total: number;
  lostSkill: boolean;
  state: "earlier" | "current" | "future" | "coming soon";
}
export interface DevelopmentChecklist {
  effectiveAgeMonths: number;
  checkpoints: ChecklistCheckpoint[];
  current: ChecklistCheckpoint;
}
export function getEffectiveAgeMonths(child: Child, today: string): number {
  const corrected = calculateCorrectedAgeWithPretermContext(
    child.date_of_birth,
    today,
    child.gestational_age_weeks
  );
  const effectiveDob = corrected.was_corrected
    ? addDays(child.date_of_birth, corrected.days_correction)
    : child.date_of_birth;
  if (today < effectiveDob) return 0;
  let months = Math.max(
    0,
    (Number(today.slice(0, 4)) - Number(effectiveDob.slice(0, 4))) * 12 +
      Number(today.slice(5, 7)) -
      Number(effectiveDob.slice(5, 7))
  );
  while (months > 0 && addMonths(effectiveDob, months) > today) months -= 1;
  while (addMonths(effectiveDob, months + 1) <= today) months += 1;
  return months;
}
export function getChecklist(
  child: Child,
  observations: MilestoneObservation[],
  flags: MilestoneCheckpointFlag[],
  today: string
): DevelopmentChecklist {
  const effectiveAgeMonths = getEffectiveAgeMonths(child, today);
  const currentMonth = CHECKPOINT_MONTHS.filter((m) => m <= effectiveAgeMonths).at(-1) ?? 2;
  const obs = new Map(observations.map((o) => [o.milestone_code, o]));
  const lost = new Map(flags.map((f) => [f.checkpoint_months, f.lost_skill]));
  const checkpoints = CHECKPOINT_MONTHS.map((months): ChecklistCheckpoint => {
    const state =
      months === currentMonth
        ? effectiveAgeMonths < 2
          ? "coming soon"
          : "current"
        : months < currentMonth
          ? "earlier"
          : "future";
    const items = milestoneCatalog.items
      .filter((item) => item.checkpoint_months === months)
      .map((item) => {
        const answer = obs.get(item.code);
        return {
          ...item,
          answer: answer?.answer ?? null,
          observedDate: answer?.observed_date,
          note: answer?.note,
        };
      });
    return {
      months,
      items,
      yesCount: items.filter((item) => item.answer === "yes").length,
      total: items.length,
      lostSkill: lost.get(months) ?? false,
      state,
    };
  });
  return {
    effectiveAgeMonths,
    checkpoints,
    current: checkpoints.find((c) => c.months === currentMonth)!,
  };
}
export function getGuidance(checklist: DevelopmentChecklist): {
  level: "none" | "mention" | "soon";
  message: string | null;
} {
  if (
    checklist.checkpoints.some(
      (c) => (c.state === "current" || c.state === "earlier") && c.lostSkill
    )
  )
    return {
      level: "soon",
      message: "Please talk to a health worker soon about the skill your child lost.",
    };
  const count = checklist.current.items.filter(
    (item) => item.answer === "not_yet" || item.answer === "not_sure"
  ).length;
  if (count >= NOT_YET_MENTION_THRESHOLD)
    return {
      level: "mention",
      message: "Not yet is common. You can mention this at your next clinic visit.",
    };
  return { level: "none", message: null };
}
