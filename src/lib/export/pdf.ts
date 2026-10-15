/**
 * Offline PDF Child Health Record Export & Share.
 *
 * Implements 100% offline, on-device MOH 216 child health report generation and sharing.
 *
 * PRIVACY RULES:
 * - Generation is 100% on-device. No telemetry, no external services, no cloud rendering.
 * - Cache files use generic naming (mama-na-mtoto-report-YYYY-MM-DD.pdf); never child's name.
 * - If includeChildName is false, name is completely stripped from the report.
 * - Share is wrapped in withLockSuspended to prevent lock interruption.
 */

import { Capacitor } from "@capacitor/core";
import type { ChildBundle } from "../db/services/visit";
import { buildReportModel, type ReportModel, type ReportOptions } from "./reportModel";
import { generateReportPdf } from "./pdfReport";
import { PDF_REPORT_FILENAME_PREFIX } from "./pdfConfig";

export { buildReportModel, generateReportPdf };
export type { ReportModel, ReportOptions };

export interface ExportReportResult {
  success: boolean;
  filename: string;
  bytes: number;
  cancelled?: boolean;
  error?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Cleans up temporary PDF report files from the cache.
 */
export async function cleanupReportTempFiles(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { Directory, Filesystem } = await import("@capacitor/filesystem");
  try {
    const listing = await Filesystem.readdir({ path: ".", directory: Directory.Cache });
    await Promise.all(
      listing.files
        .filter((file) => file.name.startsWith(PDF_REPORT_FILENAME_PREFIX))
        .map((file) =>
          Filesystem.deleteFile({ path: file.name, directory: Directory.Cache }).catch(() => {})
        )
    );
  } catch {
    // Cache cleanup is best-effort
  }
}

/**
 * Downloads the PDF directly on web browsers.
 */
function downloadWebPdf(filename: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates and shares or downloads the child health report PDF.
 */
export async function exportAndShareReportPdf(
  bundle: ChildBundle,
  options: ReportOptions = {},
  now: Date = new Date()
): Promise<ExportReportResult> {
  const dateStr = now.toISOString().slice(0, 10);
  const filename = `${PDF_REPORT_FILENAME_PREFIX}${dateStr}.pdf`;

  try {
    // Yield to allow UI progress spinner to render on low-end hardware
    await new Promise((resolve) => setTimeout(resolve, 50));

    // 1. Build pure model
    const model = buildReportModel(bundle, options, now);

    // 2. Generate PDF bytes
    const pdfBytes = await generateReportPdf(model);
    const bytesCount = pdfBytes.byteLength;

    // 3. Share or download
    if (Capacitor.isNativePlatform()) {
      const { Directory, Filesystem } = await import("@capacitor/filesystem");
      const { Share } = await import("@capacitor/share");
      const { withLockSuspended } = await import("@/lib/lock/service");

      await cleanupReportTempFiles();

      const fileResult = await Filesystem.writeFile({
        path: filename,
        data: bytesToBase64(pdfBytes),
        directory: Directory.Cache,
      });

      let wasCancelled = false;
      try {
        await withLockSuspended(async () => {
          await Share.share({
            title: "Mama na Mtoto child health report",
            url: fileResult.uri,
            dialogTitle: "Share child health report",
          });
        });
      } catch (shareErr: unknown) {
        // User cancellation is not an error
        const msg = String(shareErr).toLowerCase();
        if (msg.includes("cancel") || msg.includes("dismiss")) {
          wasCancelled = true;
        } else {
          throw shareErr;
        }
      }

      return {
        success: true,
        filename,
        bytes: bytesCount,
        cancelled: wasCancelled,
      };
    }

    // Web fallback
    if (typeof document !== "undefined") {
      downloadWebPdf(filename, pdfBytes);
      return {
        success: true,
        filename,
        bytes: bytesCount,
      };
    }

    // Node environment fallback
    return {
      success: true,
      filename,
      bytes: bytesCount,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      filename,
      bytes: 0,
      error: errorMsg,
    };
  }
}

/**
 * Backward compatibility stub for generateChildHealthRecordPdf.
 */
export async function generateChildHealthRecordPdf(
  data: {
    child: ChildBundle["child"];
    visits: ChildBundle["visits"];
    indicatorResults: ChildBundle["indicatorResults"];
    immunizations: ChildBundle["immunizations"];
  },
  options: ReportOptions = {}
): Promise<Uint8Array> {
  const model = buildReportModel(data, options);
  return generateReportPdf(model);
}
