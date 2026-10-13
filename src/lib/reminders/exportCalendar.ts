import { Capacitor } from "@capacitor/core";
import type { Database } from "../db/repositories";
import type { Child } from "../db/schema";
import { buildSchedule } from "../kepi/schedule";
import type { AdministeredRecord, VaccineChild } from "../kepi/types";
import { buildScheduleCalendarEvents, generateIcsCalendar } from "./ics";

export const CALENDAR_EXPORT_FILENAME = "mama-na-mtoto-vaccines.ics";

export type CalendarExportScope = { type: "child"; childId: string } | { type: "all" };

export type CalendarExportResult =
  | { status: "shared" | "downloaded"; eventCount: number }
  | { status: "nothing_to_export"; eventCount: 0 }
  | { status: "error"; code: "EXPORT_FAILED" | "SHARE_UNAVAILABLE" };

export interface CalendarExportAdapters {
  platform?: "native" | "web";
  downloadWeb?: (filename: string, content: string) => void;
  shareNative?: (filename: string, content: string) => Promise<void>;
}

function toVaccineChild(child: Child): VaccineChild {
  return {
    id: child.id,
    first_name: child.first_name,
    date_of_birth: child.date_of_birth,
    sex: child.sex,
    malaria_vaccine_area: child.malaria_vaccine_area,
    yellow_fever_area: child.yellow_fever_area,
  };
}

function downloadWeb(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function shareNative(filename: string, content: string): Promise<void> {
  const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  await removeCalendarExport();
  const file = await Filesystem.writeFile({
    path: filename,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  const { withLockSuspended } = await import("@/lib/lock/service");
  await withLockSuspended(async () => {
    await Share.share({
      title: "Mama na Mtoto vaccine dates",
      url: file.uri,
      dialogTitle: "Add vaccine dates to your calendar",
    });
  });
}

export async function removeCalendarExport(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { Directory, Filesystem } = await import("@capacitor/filesystem");
  try {
    await Filesystem.deleteFile({ path: CALENDAR_EXPORT_FILENAME, directory: Directory.Cache });
  } catch {
    // The cache file is optional and is absent on a first export.
  }
}

export async function exportCalendar(
  database: Database,
  scope: CalendarExportScope,
  includeChildName = false,
  adapters: CalendarExportAdapters = {}
): Promise<CalendarExportResult> {
  try {
    const children = await database.children.findAll();
    const selectedChildren =
      scope.type === "all"
        ? children
        : children.filter((child) => child.id === scope.childId);
    if (selectedChildren.length === 0) return { status: "nothing_to_export", eventCount: 0 };

    const today = new Date();
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const events = [];
    for (const child of selectedChildren) {
      const rows = await database.immunizations.findByChildId(child.id);
      const administered: AdministeredRecord[] = rows.map(({ vaccine_code, date_administered }) => ({
        vaccine_code,
        date_administered,
      }));
      const vaccineChild = toVaccineChild(child);
      const schedule = buildSchedule(vaccineChild, administered, todayString);
      events.push(...buildScheduleCalendarEvents(vaccineChild, schedule, includeChildName));
    }

    if (events.length === 0) return { status: "nothing_to_export", eventCount: 0 };
    const content = generateIcsCalendar(events);
    const native = adapters.platform === "native" ||
      (adapters.platform === undefined && Capacitor.isNativePlatform());

    if (native) {
      if (adapters.shareNative) await adapters.shareNative(CALENDAR_EXPORT_FILENAME, content);
      else await shareNative(CALENDAR_EXPORT_FILENAME, content);
      return { status: "shared", eventCount: events.length };
    }

    if (adapters.downloadWeb) adapters.downloadWeb(CALENDAR_EXPORT_FILENAME, content);
    else if (typeof document !== "undefined") downloadWeb(CALENDAR_EXPORT_FILENAME, content);
    return { status: "downloaded", eventCount: events.length };
  } catch (error) {
    const code = error instanceof Error && error.message === "SHARE_UNAVAILABLE"
      ? "SHARE_UNAVAILABLE"
      : "EXPORT_FAILED";
    return { status: "error", code };
  }
}