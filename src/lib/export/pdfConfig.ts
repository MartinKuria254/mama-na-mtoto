/**
 * PDF Report Configuration and Engineering Defaults.
 *
 * All unreviewed engineering defaults are declared here and documented in docs/PDF_REPORT.md.
 */

// UNREVIEWED ENGINEERING DEFAULT: Default report language when not specified
export const PDF_REPORT_DEFAULT_LANGUAGE: "en" | "sw" = "en";

// UNREVIEWED ENGINEERING DEFAULT: Default whether to include child's name (clinics usually need identification)
export const PDF_REPORT_INCLUDE_NAME_DEFAULT = true;

// UNREVIEWED ENGINEERING DEFAULT: Minimum months displayed on growth chart X-axis
export const PDF_CHART_MIN_X_MONTHS = 24;

// UNREVIEWED ENGINEERING DEFAULT: Maximum months displayed on growth chart X-axis (WHO under-5 limit)
export const PDF_CHART_MAX_X_MONTHS = 60;

// UNREVIEWED ENGINEERING DEFAULT: Padding months added ahead of child's current age on chart X-axis
export const PDF_CHART_X_AHEAD_MONTHS = 3;

// UNREVIEWED ENGINEERING DEFAULT: Growth chart Z-score Y-axis lower bound
export const PDF_CHART_Y_MIN = -4;

// UNREVIEWED ENGINEERING DEFAULT: Growth chart Z-score Y-axis upper bound
export const PDF_CHART_Y_MAX = 4;

// UNREVIEWED ENGINEERING DEFAULT: Reference Z-score lines drawn and labelled on charts
export const PDF_CHART_REFERENCE_LINES = [-3, -2, 0, 2, 3] as const;

// UNREVIEWED ENGINEERING DEFAULT: Generic cache file prefix (never contains child name)
export const PDF_REPORT_FILENAME_PREFIX = "mama-na-mtoto-report-";

// UNREVIEWED ENGINEERING DEFAULT: Minimum font sizes per specification
export const PDF_FONT_SIZE_BODY = 11;
export const PDF_FONT_SIZE_TABLE = 9;
export const PDF_FONT_SIZE_HEADER = 16;
export const PDF_FONT_SIZE_SECTION = 13;
export const PDF_FONT_SIZE_FOOTER = 8;

// UNREVIEWED ENGINEERING DEFAULT: Margins (in mm) for A4 portrait layout
export const PDF_PAGE_MARGIN_MM = 14;
