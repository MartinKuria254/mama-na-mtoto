/**
 * Vector PDF Report Generator for Mama na Mtoto.
 *
 * Implements MOH 216 Child Health Summary:
 * - 100% on-device vector graphics rendering via jsPDF.
 * - Dynamic import of jsPDF (no app-start overhead).
 * - Printable in black and white (never relies on color alone; uses line styles & markers).
 * - Automatic pagination with repeated table headers and no orphaned headers.
 * - Two-pass page numbering ("Page x of y") and companion disclaimer footer.
 */

import type { ReportModel, ReportChartSeries } from "./reportModel";
import {
  PDF_PAGE_MARGIN_MM,
  PDF_FONT_SIZE_BODY,
  PDF_FONT_SIZE_TABLE,
  PDF_FONT_SIZE_HEADER,
  PDF_FONT_SIZE_SECTION,
  PDF_FONT_SIZE_FOOTER,
  PDF_CHART_REFERENCE_LINES,
} from "./pdfConfig";

const PAGE_WIDTH_MM = 210;
const MARGIN_MM = PDF_PAGE_MARGIN_MM;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - MARGIN_MM * 2;
const MAX_CONTENT_Y_MM = 275;

type PdfDocument = InstanceType<typeof import("jspdf").jsPDF>;

interface PdfContext {
  doc: PdfDocument;
  y: number;
}

function checkPageBreak(ctx: PdfContext, neededHeight: number): void {
  if (ctx.y + neededHeight > MAX_CONTENT_Y_MM) {
    ctx.doc.addPage();
    ctx.y = MARGIN_MM + 5;
  }
}

/**
 * Draws the document header on the first page.
 */
function drawHeader(ctx: PdfContext, model: ReportModel): void {
  const { doc } = ctx;
  const h = model.header;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_HEADER);
  doc.setTextColor(20, 20, 20);
  doc.text(h.title, MARGIN_MM, ctx.y);
  ctx.y += 6;

  // Accent line
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_MM, ctx.y, MARGIN_MM + CONTENT_WIDTH_MM, ctx.y);
  ctx.y += 6;

  // Demographics Grid
  doc.setFont("helvetica", "normal");
  doc.setFontSize(PDF_FONT_SIZE_BODY);

  const colWidth = CONTENT_WIDTH_MM / 2;

  // Row 1
  if (h.childName) {
    doc.setFont("helvetica", "bold");
    doc.text(`Child: ${h.childName}`, MARGIN_MM, ctx.y);
    doc.setFont("helvetica", "normal");
  } else {
    doc.text(`Sex: ${h.sex}`, MARGIN_MM, ctx.y);
  }
  doc.text(`Generated: ${h.generatedDate}`, MARGIN_MM + colWidth, ctx.y);
  ctx.y += 5.5;

  // Row 2
  if (h.childName) {
    doc.text(`DOB: ${h.dateOfBirth} (${h.sex})`, MARGIN_MM, ctx.y);
  } else {
    doc.text(`DOB: ${h.dateOfBirth}`, MARGIN_MM, ctx.y);
  }
  doc.text(`Current Age: ${h.currentAge}`, MARGIN_MM + colWidth, ctx.y);
  ctx.y += 5.5;

  // Row 3: Standards / Versions
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Standards: ${h.growthReferenceVersion} | Schedule: ${h.scheduleVersion}`,
    MARGIN_MM,
    ctx.y
  );
  doc.setTextColor(20, 20, 20);
  ctx.y += 8;
}

/**
 * Draws the latest growth measurements summary box.
 */
function drawLatestSummary(ctx: PdfContext, model: ReportModel): void {
  const s = model.latestSummary;
  if (!s) return;

  const { doc } = ctx;
  checkPageBreak(ctx, 35);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_SECTION);
  doc.text("Latest Growth Assessment", MARGIN_MM, ctx.y);
  ctx.y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(PDF_FONT_SIZE_TABLE + 1);
  doc.text(`Visit Date: ${s.visitDate} (Age: ${s.ageDisplay})`, MARGIN_MM, ctx.y);
  ctx.y += 5;

  // Draw measurements table box
  const boxTop = ctx.y;
  const col1 = MARGIN_MM + 2;
  const col2 = MARGIN_MM + 60;
  const col3 = MARGIN_MM + 95;
  const col4 = MARGIN_MM + 125;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_TABLE);
  doc.text("Indicator", col1, ctx.y + 4);
  doc.text("Value", col2, ctx.y + 4);
  doc.text("WHO Z-Score", col3, ctx.y + 4);
  doc.text("Classification", col4, ctx.y + 4);
  ctx.y += 7;

  doc.setLineWidth(0.2);
  doc.setDrawColor(180, 180, 180);
  doc.line(MARGIN_MM, ctx.y, MARGIN_MM + CONTENT_WIDTH_MM, ctx.y);

  doc.setFont("helvetica", "normal");
  for (const m of s.measurements) {
    ctx.y += 4.5;
    if (m.isFlagged) doc.setFont("helvetica", "bold");
    doc.text(m.name, col1, ctx.y);
    doc.text(m.value, col2, ctx.y);
    doc.text(m.zScore, col3, ctx.y);
    doc.text(m.category, col4, ctx.y);
    if (m.isFlagged) doc.setFont("helvetica", "normal");
  }

  // MUAC row if present
  if (s.muacDisplay) {
    ctx.y += 4.5;
    doc.text("MUAC", col1, ctx.y);
    doc.text(s.muacDisplay, col2, ctx.y);
    doc.text("-", col3, ctx.y);
    doc.text(s.muacBand || "-", col4, ctx.y);
  }

  ctx.y += 3;
  // Border around summary box
  doc.rect(MARGIN_MM, boxTop, CONTENT_WIDTH_MM, ctx.y - boxTop);
  ctx.y += 5;

  // Trend alerts
  if (s.trendAlerts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(160, 20, 20);
    for (const alert of s.trendAlerts) {
      doc.text(`[!] ${alert}`, MARGIN_MM, ctx.y);
      ctx.y += 4.5;
    }
    doc.setTextColor(20, 20, 20);
    doc.setFont("helvetica", "normal");
  }

  // Health worker advisory
  if (s.healthWorkerNotice) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`* ${s.healthWorkerNotice}`, MARGIN_MM, ctx.y);
    ctx.y += 6;
  }
}

/**
 * Draws a single vector growth chart using jsPDF primitives.
 * Printable in black and white using standard line styles, markers, and axis labels.
 */
function drawSingleChart(
  ctx: PdfContext,
  chart: ReportChartSeries,
  xOffset: number,
  yOffset: number,
  width: number,
  height: number
): void {
  const { doc } = ctx;

  // Chart Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(chart.title, xOffset, yOffset + 4);

  const plotX = xOffset + 12;
  const plotY = yOffset + 8;
  const plotW = width - 15;
  const plotH = height - 16;

  // Plot border
  doc.setDrawColor(80, 80, 80);
  doc.setLineWidth(0.4);
  doc.rect(plotX, plotY, plotW, plotH);

  if (!chart.hasData) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(
      chart.emptyMessage || "No measurements yet",
      plotX + plotW / 2 - 20,
      plotY + plotH / 2
    );
    doc.setTextColor(20, 20, 20);
    return;
  }

  // Y-axis scale: -4 to +4
  const mapY = (z: number) => {
    const fraction = (z - chart.yMin) / (chart.yMax - chart.yMin);
    return plotY + plotH - fraction * plotH;
  };

  // X-axis scale: 0 to xMax
  const mapX = (months: number) => {
    const fraction = (months - chart.xMin) / (chart.xMax - chart.xMin);
    return plotX + fraction * plotW;
  };

  // Draw reference lines (-3, -2, 0, +2, +3)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);

  for (const refZ of PDF_CHART_REFERENCE_LINES) {
    const yCoord = mapY(refZ);
    // Axis label
    const sign = refZ > 0 ? `+${refZ}` : `${refZ}`;
    doc.text(sign, xOffset + 4, yCoord + 1);

    if (refZ === 0) {
      // Solid median reference line
      doc.setDrawColor(120, 120, 120);
      doc.setLineWidth(0.3);
      doc.line(plotX, yCoord, plotX + plotW, yCoord);
    } else {
      // Dashed reference lines for +/-2 and +/-3
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      // Simulate dashed line
      const step = 2.5;
      for (let lx = plotX; lx < plotX + plotW; lx += step * 2) {
        doc.line(lx, yCoord, Math.min(lx + step, plotX + plotW), yCoord);
      }
    }
  }

  // X-axis ticks every 6 or 12 months
  const tickStepMonths = chart.xMax > 36 ? 12 : 6;
  for (let m = 0; m <= chart.xMax; m += tickStepMonths) {
    const xCoord = mapX(m);
    doc.setDrawColor(120, 120, 120);
    doc.setLineWidth(0.3);
    doc.line(xCoord, plotY + plotH, xCoord, plotY + plotH + 1.5);
    doc.text(`${m}m`, xCoord - 2, plotY + plotH + 4.5);
  }

  doc.setTextColor(20, 20, 20);

  // Plot child's plausible points and connecting lines
  if (chart.points.length > 0) {
    doc.setDrawColor(20, 20, 20);
    doc.setLineWidth(0.6);

    for (let i = 0; i < chart.points.length - 1; i++) {
      const p1 = chart.points[i];
      const p2 = chart.points[i + 1];
      const x1 = mapX(p1.ageMonths);
      const y1 = mapY(p1.clampedZScore);
      const x2 = mapX(p2.ageMonths);
      const y2 = mapY(p2.clampedZScore);
      doc.line(x1, y1, x2, y2);
    }

    // Draw markers
    doc.setFillColor(30, 30, 30);
    for (const p of chart.points) {
      const px = mapX(p.ageMonths);
      const py = mapY(p.clampedZScore);
      doc.circle(px, py, 1.0, "FD");
      if (p.isClamped) {
        doc.setFontSize(6);
        doc.text("*", px + 1.2, py - 0.8);
      }
    }
  }

  // Footnote if points were clamped or flagged
  if (chart.flaggedPointsCount > 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `* ${chart.flaggedPointsCount} implausible point(s) excluded from curve`,
      plotX,
      plotY + plotH + 7.5
    );
    doc.setTextColor(20, 20, 20);
  }
}

/**
 * Draws all 4 growth charts (2x2 grid or stacked).
 * Minimum chart width is 80 mm; each chart is 86 mm wide.
 */
function drawCharts(ctx: PdfContext, model: ReportModel): void {
  if (model.charts.length === 0) return;

  checkPageBreak(ctx, 110);

  const { doc } = ctx;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_SECTION);
  doc.text("Longitudinal Growth Curves", MARGIN_MM, ctx.y);
  ctx.y += 4;

  const chartW = 86;
  const chartH = 46;
  const gapX = 10;
  const gapY = 6;

  for (let i = 0; i < model.charts.length; i += 2) {
    checkPageBreak(ctx, chartH + gapY + 5);

    const c1 = model.charts[i];
    const c2 = model.charts[i + 1];

    if (c1) {
      drawSingleChart(ctx, c1, MARGIN_MM, ctx.y, chartW, chartH);
    }
    if (c2) {
      drawSingleChart(ctx, c2, MARGIN_MM + chartW + gapX, ctx.y, chartW, chartH);
    }

    ctx.y += chartH + gapY;
  }
  ctx.y += 4;
}

/**
 * Draws paginated visit table with repeated headers and no orphaned headers.
 */
function drawVisitTable(ctx: PdfContext, model: ReportModel): void {
  if (model.visits.length === 0) return;

  const { doc } = ctx;
  checkPageBreak(ctx, 25);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_SECTION);
  doc.text("Clinic Visit History", MARGIN_MM, ctx.y);
  ctx.y += 5;

  const colWidths = [22, 18, 14, 18, 16, 14, 18, 18, 18, 26]; // Total: 182 mm
  const headers = [
    "Date",
    "Age",
    "Wt(kg)",
    "Ht(cm)",
    "HC(cm)",
    "MUAC",
    "WAZ",
    "HAZ",
    "WHZ",
    "Notes",
  ];

  const drawTableHeader = () => {
    doc.setFillColor(240, 240, 240);
    doc.rect(MARGIN_MM, ctx.y, CONTENT_WIDTH_MM, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);

    let currX = MARGIN_MM + 1;
    for (let i = 0; i < headers.length; i++) {
      doc.text(headers[i], currX, ctx.y + 4.2);
      currX += colWidths[i];
    }
    ctx.y += 6;
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_MM, ctx.y, MARGIN_MM + CONTENT_WIDTH_MM, ctx.y);
  };

  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);

  for (const row of model.visits) {
    const rowHeight = 5.2;

    if (ctx.y + rowHeight > MAX_CONTENT_Y_MM) {
      doc.addPage();
      ctx.y = MARGIN_MM + 5;
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }

    if (row.isFlagged) {
      doc.setFillColor(255, 245, 245);
      doc.rect(MARGIN_MM, ctx.y, CONTENT_WIDTH_MM, rowHeight, "F");
      doc.setFont("helvetica", "bold");
    }

    let currX = MARGIN_MM + 1;
    const values = [
      row.visitDate,
      row.ageDisplay,
      row.weight,
      row.height,
      row.headCirc,
      row.muac,
      row.waz,
      row.haz,
      row.whz,
      row.notes || "-",
    ];

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      // Trim notes to avoid overflow
      const maxW = colWidths[i] - 1.5;
      const printedVal = doc.getTextWidth(val) > maxW ? `${val.slice(0, 14)}...` : val;
      doc.text(printedVal, currX, ctx.y + 3.8);
      currX += colWidths[i];
    }

    if (row.isFlagged) {
      doc.setFont("helvetica", "normal");
    }

    ctx.y += rowHeight;
  }

  ctx.y += 6;
}

/**
 * Draws the KEPI immunization sections (administered doses + remaining schedule).
 */
function drawVaccinesSection(ctx: PdfContext, model: ReportModel): void {
  const { doc } = ctx;
  const vac = model.vaccines;

  checkPageBreak(ctx, 30);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_SECTION);
  doc.text("Immunization Records (KEPI Schedule)", MARGIN_MM, ctx.y);
  ctx.y += 6;

  // 1. Administered Table
  doc.setFontSize(PDF_FONT_SIZE_BODY);
  doc.text("Administered Vaccines", MARGIN_MM, ctx.y);
  ctx.y += 4.5;

  const adminColWidths = [70, 25, 45, 42]; // Total: 182 mm
  const adminHeaders = ["Vaccine", "Dose", "Date Administered", "Batch No."];

  const drawAdminHeader = () => {
    doc.setFillColor(240, 240, 240);
    doc.rect(MARGIN_MM, ctx.y, CONTENT_WIDTH_MM, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(PDF_FONT_SIZE_TABLE);

    let currX = MARGIN_MM + 1;
    for (let i = 0; i < adminHeaders.length; i++) {
      doc.text(adminHeaders[i], currX, ctx.y + 4.2);
      currX += adminColWidths[i];
    }
    ctx.y += 6;
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_MM, ctx.y, MARGIN_MM + CONTENT_WIDTH_MM, ctx.y);
  };

  drawAdminHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(PDF_FONT_SIZE_TABLE);

  if (vac.administered.length === 0) {
    ctx.y += 5;
    doc.setFont("helvetica", "italic");
    doc.text("No administered vaccines recorded.", MARGIN_MM + 2, ctx.y);
    doc.setFont("helvetica", "normal");
    ctx.y += 6;
  } else {
    for (const dose of vac.administered) {
      const rowHeight = 5.2;
      if (ctx.y + rowHeight > MAX_CONTENT_Y_MM) {
        doc.addPage();
        ctx.y = MARGIN_MM + 5;
        drawAdminHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(PDF_FONT_SIZE_TABLE);
      }

      let currX = MARGIN_MM + 1;
      const values = [
        dose.vaccineName,
        `Dose ${dose.doseNumber}`,
        dose.dateAdministered,
        dose.batchNumber,
      ];
      for (let i = 0; i < values.length; i++) {
        doc.text(values[i], currX, ctx.y + 3.8);
        currX += adminColWidths[i];
      }
      ctx.y += rowHeight;
    }
    ctx.y += 6;
  }

  // 2. Remaining / Upcoming Schedule Table
  checkPageBreak(ctx, 25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(PDF_FONT_SIZE_BODY);
  doc.text("Upcoming & Due Vaccines", MARGIN_MM, ctx.y);
  ctx.y += 4.5;

  const remColWidths = [45, 55, 20, 35, 27]; // Total: 182 mm
  const remHeaders = ["Milestone", "Vaccine", "Dose", "Target Date", "Status"];

  const drawRemHeader = () => {
    doc.setFillColor(240, 240, 240);
    doc.rect(MARGIN_MM, ctx.y, CONTENT_WIDTH_MM, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(PDF_FONT_SIZE_TABLE);

    let currX = MARGIN_MM + 1;
    for (let i = 0; i < remHeaders.length; i++) {
      doc.text(remHeaders[i], currX, ctx.y + 4.2);
      currX += remColWidths[i];
    }
    ctx.y += 6;
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_MM, ctx.y, MARGIN_MM + CONTENT_WIDTH_MM, ctx.y);
  };

  drawRemHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(PDF_FONT_SIZE_TABLE);

  if (vac.remaining.length === 0) {
    ctx.y += 5;
    doc.setFont("helvetica", "italic");
    doc.text("All standard immunization contacts completed.", MARGIN_MM + 2, ctx.y);
    doc.setFont("helvetica", "normal");
    ctx.y += 6;
  } else {
    for (const dose of vac.remaining) {
      const rowHeight = 5.2;
      if (ctx.y + rowHeight > MAX_CONTENT_Y_MM) {
        doc.addPage();
        ctx.y = MARGIN_MM + 5;
        drawRemHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(PDF_FONT_SIZE_TABLE);
      }

      if (
        dose.status === "Due Now" ||
        dose.status === "Overdue" ||
        dose.status === "Inastahili Sasa" ||
        dose.status === "Imechelewa"
      ) {
        doc.setFont("helvetica", "bold");
      }

      let currX = MARGIN_MM + 1;
      const values = [
        dose.contactName,
        dose.vaccineName,
        `Dose ${dose.doseNumber}`,
        dose.dueDate,
        dose.status,
      ];
      for (let i = 0; i < values.length; i++) {
        doc.text(values[i], currX, ctx.y + 3.8);
        currX += remColWidths[i];
      }

      doc.setFont("helvetica", "normal");
      ctx.y += rowHeight;
    }
  }
}

/**
 * Draws footers on every page in a second pass.
 */
function drawFooters(doc: PdfDocument, model: ReportModel): void {
  const totalPages = doc.getNumberOfPages();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Separator line
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_MM, 283, MARGIN_MM + CONTENT_WIDTH_MM, 283);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(PDF_FONT_SIZE_FOOTER);
    doc.setTextColor(90, 90, 90);

    // Disclaimer left (wrapped)
    const disclaimerLines = doc.splitTextToSize(model.footer.disclaimer, CONTENT_WIDTH_MM - 30);
    doc.text(disclaimerLines, MARGIN_MM, 286.5);

    // Page number right
    const pageStr = model.footer.pageText(p, totalPages);
    doc.text(pageStr, MARGIN_MM + CONTENT_WIDTH_MM - 15, 286.5);
  }
}

function drawDevelopmentSection(ctx: PdfContext, model: ReportModel): void {
  const section = model.development;
  if (!section) return;
  checkPageBreak(
    ctx,
    18 +
      section.checkpointSummaries.length * 4.5 +
      section.lostSkillSummaries.length * 4.5 +
      section.currentNoticed.length * 5 +
      6
  );
  ctx.doc.setFont("helvetica", "bold");
  ctx.doc.setFontSize(PDF_FONT_SIZE_SECTION);
  ctx.doc.text(section.title, MARGIN_MM, ctx.y);
  ctx.y += 5;
  ctx.doc.setFont("helvetica", "normal");
  ctx.doc.setFontSize(PDF_FONT_SIZE_TABLE);
  for (const summary of section.checkpointSummaries) {
    ctx.doc.text(summary, MARGIN_MM, ctx.y);
    ctx.y += 4.5;
  }
  for (const summary of section.lostSkillSummaries) {
    ctx.doc.text(summary, MARGIN_MM, ctx.y);
    ctx.y += 4.5;
  }
  for (const item of section.currentNoticed) {
    const lines = ctx.doc.splitTextToSize(`• ${item}`, CONTENT_WIDTH_MM);
    ctx.doc.text(lines, MARGIN_MM, ctx.y);
    ctx.y += lines.length * 4.5;
  }
  ctx.doc.setFont("helvetica", "italic");
  ctx.doc.text(section.note, MARGIN_MM, ctx.y);
  ctx.y += 6;
  ctx.doc.setFont("helvetica", "normal");
}

/**
 * Generates the vector PDF document from a prepared ReportModel.
 * Dynamically imports jsPDF only when invoked.
 */
export async function generateReportPdf(model: ReportModel): Promise<Uint8Array> {
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const ctx: PdfContext = {
    doc,
    y: MARGIN_MM + 2,
  };

  // 1. Header
  drawHeader(ctx, model);

  // 2. Latest summary
  drawLatestSummary(ctx, model);

  // 3. Growth charts
  drawCharts(ctx, model);

  // 4. Visit history table
  drawVisitTable(ctx, model);

  // 5. Vaccines section
  drawVaccinesSection(ctx, model);

  // 6. Development summary
  drawDevelopmentSection(ctx, model);

  // 6. Multi-page footers
  drawFooters(doc, model);

  // Output as Uint8Array
  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}
