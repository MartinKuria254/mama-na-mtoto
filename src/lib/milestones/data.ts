import raw from "@/data/milestones/milestones.json";
import rawSw from "@/data/milestones/milestones.sw.json";
import type { DevelopmentArea } from "../db/schema";
import { CHECKPOINT_MONTHS } from "./config";

export interface MilestoneItem {
  code: string;
  area: DevelopmentArea;
  checkpoint_months: number;
  text_en: string;
  flags: { local_adaptation: boolean; needs_materials: boolean };
}
export interface MilestoneCatalog {
  version: string;
  source: { title: string; organisation: string; year: number; license_note: string };
  checkpoints: { months: number; item_count: number }[];
  items: MilestoneItem[];
}
export const milestoneCatalog = raw as MilestoneCatalog;
export const milestoneSwahili = rawSw as Record<string, { text_sw: string; review_status: string }>;

export function milestoneText(item: MilestoneItem, language: "en" | "sw"): string {
  return language === "sw" ? milestoneSwahili[item.code]?.text_sw || item.text_en : item.text_en;
}

export function validateMilestoneData(data: unknown, sw: unknown): string[] {
  const errors: string[] = [];
  if (!data || typeof data !== "object") return ["catalog must be an object"];
  const catalog = data as MilestoneCatalog;
  if (!Array.isArray(catalog.checkpoints) || catalog.checkpoints.length !== 12)
    errors.push("expected 12 checkpoints");
  if (!Array.isArray(catalog.items) || catalog.items.length !== 159)
    errors.push("expected 159 items");
  if (!Array.isArray(catalog.items)) return errors;
  const codes = new Set<string>();
  const counts = new Map<number, number>();
  for (const item of catalog.items) {
    if (!/^M(02|04|06|09|12|15|18|24|30|36|48|60)_(SOC|LAN|COG|MOV)_\d{2}$/.test(item.code))
      errors.push(`invalid code ${item.code}`);
    if (codes.has(item.code)) errors.push(`duplicate code ${item.code}`);
    codes.add(item.code);
    if (!item.text_en?.trim()) errors.push(`missing English text ${item.code}`);
    counts.set(item.checkpoint_months, (counts.get(item.checkpoint_months) || 0) + 1);
    if (
      typeof item.flags?.local_adaptation !== "boolean" ||
      typeof item.flags?.needs_materials !== "boolean"
    )
      errors.push(`invalid flags ${item.code}`);
  }
  for (const month of CHECKPOINT_MONTHS)
    if (counts.get(month) !== catalog.checkpoints.find((c) => c.months === month)?.item_count)
      errors.push(`count mismatch ${month}`);
  const translations = sw as Record<string, { text_sw?: string; review_status?: string }>;
  for (const item of catalog.items)
    if (
      !translations?.[item.code]?.text_sw ||
      translations[item.code]?.review_status !== "machine-drafted, needs native review"
    )
      errors.push(`missing Swahili review mark ${item.code}`);
  return errors;
}
