/**
 * Local Data Export and Backup Module.
 *
 * Implements 100% offline, on-device data export for parents:
 * 1. Full JSON backup file (children, visits, growth indicator results, immunizations)
 * 2. Standard .ics calendar file for upcoming immunization reminders
 *
 * Uses Capacitor Filesystem & Share on native Android, with standard Web Blob download on web.
 * PRIVACY GUARANTEE: Zero network calls. No data ever leaves the local device without user action.
 */

import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type { Database } from "@/lib/db/repositories";
import type { Child, Visit, IndicatorResult, Immunization } from "@/lib/db/schema";
import { buildSchedule } from "@/lib/kepi/schedule";
import { generateIcsCalendar, buildScheduleCalendarEvents } from "@/lib/reminders/ics";
import type { VaccineChild, AdministeredRecord } from "@/lib/kepi/types";

export interface LocalBackupData {
  app: string;
  version: string;
  exported_at: string;
  children: Child[];
  visits: Visit[];
  indicator_results: IndicatorResult[];
  immunizations: Immunization[];
  settings: Record<string, string>;
}

/**
 * Downloads or shares a text file on native Android or web.
 */
export async function downloadOrShareFile(
  filename: string,
  content: string,
  mimeType: string,
  shareTitle: string
): Promise<{ success: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const fileResult = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });

      await Share.share({
        title: shareTitle,
        url: fileResult.uri,
        dialogTitle: shareTitle,
      });

      return { success: true, message: `Exported and shared ${filename}` };
    } catch (err) {
      console.error("Native export error:", err);
      return { success: false, message: `Native export failed: ${String(err)}` };
    }
  }

  // Web fallback: standard Blob download
  if (typeof document !== "undefined" && typeof window !== "undefined") {
    try {
      const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return { success: true, message: `Downloaded ${filename}` };
    } catch (err) {
      console.error("Web download error:", err);
      return { success: false, message: `Download failed: ${String(err)}` };
    }
  }

  // Non-browser / Node test fallback
  return { success: true, message: `Exported ${filename}` };
}

/**
 * Generates and exports a full JSON backup of all child health records.
 */
export async function exportFullJsonBackup(
  db: Database
): Promise<{ success: boolean; message: string }> {
  try {
    const [children, visits, settings] = await Promise.all([
      db.children.findAll(),
      db.visits.findAll(),
      db.settings.getAll(),
    ]);

    // Retrieve indicator results and immunizations for each child
    const allIndicators: IndicatorResult[] = [];
    const allImmunizations: Immunization[] = [];

    for (const c of children) {
      const [inds, imms] = await Promise.all([
        db.indicatorResults.findByChildId(c.id),
        db.immunizations.findByChildId(c.id),
      ]);
      allIndicators.push(...inds);
      allImmunizations.push(...imms);
    }

    const backupPayload: LocalBackupData = {
      app: "Mama na Mtoto (MOH 216)",
      version: "1.0.0",
      exported_at: new Date().toISOString(),
      children,
      visits,
      indicator_results: allIndicators,
      immunizations: allImmunizations,
      settings,
    };

    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `mama_na_mtoto_backup_${dateStr}.json`;
    const jsonContent = JSON.stringify(backupPayload, null, 2);

    return await downloadOrShareFile(
      filename,
      jsonContent,
      "application/json",
      "Mama na Mtoto Health Record Backup"
    );
  } catch (err) {
    console.error("Failed to generate JSON backup:", err);
    return { success: false, message: `Backup generation failed: ${String(err)}` };
  }
}

/**
 * Generates and exports an .ics calendar file of upcoming vaccine reminders for a child.
 */
export async function exportChildVaccineCalendar(
  child: Child,
  db: Database,
  showChildName = true
): Promise<{ success: boolean; message: string }> {
  try {
    const immunizations = await db.immunizations.findByChildId(child.id);
    const adminRecords: AdministeredRecord[] = immunizations.map((i) => ({
      vaccine_code: i.vaccine_code,
      date_administered: i.date_administered,
    }));

    const vaccineChild: VaccineChild = {
      id: child.id,
      date_of_birth: child.date_of_birth,
      sex: child.sex,
      malaria_vaccine_area: child.malaria_vaccine_area,
      yellow_fever_area: child.yellow_fever_area,
      first_name: child.first_name,
    };

    const today = new Date().toISOString().split("T")[0];
    const schedule = buildSchedule(vaccineChild, adminRecords, today);

    // Build upcoming calendar events (child first, schedule second)
    const events = buildScheduleCalendarEvents(vaccineChild, schedule, showChildName);

    const icsContent = generateIcsCalendar(
      events,
      showChildName && child.first_name ? child.first_name : undefined
    );

    const filename = `${child.first_name.toLowerCase()}_vaccines_${today}.ics`;

    return await downloadOrShareFile(
      filename,
      icsContent,
      "text/calendar",
      `Vaccine Calendar for ${child.first_name}`
    );
  } catch (err) {
    console.error("Failed to generate vaccine calendar:", err);
    return { success: false, message: `Calendar export failed: ${String(err)}` };
  }
}
