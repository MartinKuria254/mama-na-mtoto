/**
 * Text Sanitizer for jsPDF WinAnsi / Latin-1 Font Compatibility.
 *
 * jsPDF standard built-in fonts (Helvetica, Times, Courier) use WinAnsi encoding.
 * Any unsupported Unicode characters (Unicode minus U+2212, en/em dashes, curly quotes,
 * emojis, mathematical symbols, non-breaking spaces) cause rendering corruption or crashes.
 *
 * This sanitizer maps all such characters to safe ASCII equivalents.
 */

const REPLACEMENTS: Array<[RegExp, string]> = [
  // Minus & dashes
  [/[\u2212\u2010\u2011\u2012\u2013]/g, "-"], // Unicode minus, hyphen, en dash
  [/[\u2014\u2015]/g, "--"], // Em dash, horizontal bar
  // Quotes & apostrophes
  [/[\u2018\u2019\u201A\u201B\u02BC\u02BB]/g, "'"], // Single quotes / apostrophes
  [/[\u201C\u201D\u201E\u201F]/g, '"'], // Double quotes
  [/[\u00AB\u00BB]/g, '"'], // Guillemets
  // Spaces
  [/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, " "], // Non-breaking & special spaces
  // Symbols
  [/[\u2022\u2023\u25E6\u2043\u2219]/g, "*"], // Bullet points
  [/\u2026/g, "..."], // Ellipsis
  [/\u00D7/g, "x"], // Multiplication
  [/\u00F7/g, "/"], // Division
  [/\u2264/g, "<="], // Less than or equal
  [/\u2265/g, ">="], // Greater than or equal
  [/\u2260/g, "!="], // Not equal
  [/[\u2713\u2714]/g, "[x]"], // Checkmarks
  [/[\u2717\u2718]/g, "[ ]"], // Crossmarks
  [/\u00B1/g, "+/-"], // Plus-minus
  [/\u00B0/g, " deg"], // Degree
  // Strip emojis, variation selectors, and high surrogates
  [/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ""],
  [/[\u2600-\u27BF]/g, ""], // Miscellaneous symbols / dingbats
  [/[\uFE00-\uFE0F]/g, ""], // Variation selectors
];

/**
 * Sanitizes a single string to be strictly compatible with jsPDF WinAnsi standard fonts.
 * Guaranteed to contain only standard printable characters (ASCII 32..126, newline, tab).
 */
export function sanitizePdfText(input: string | null | undefined): string {
  if (!input) return "";

  let result = input;

  for (const [pattern, replacement] of REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }

  // Decompose any remaining unicode accents if needed (NFKD)
  result = result.normalize("NFKD");

  // Keep only standard printable ASCII characters (32..126) plus newline (10) and tab (9)
  // Strips combining accents or characters > 126
  result = result.replace(/[^\x20-\x7E\n\t]/g, "");

  // Collapse multiple spaces resulting from stripped symbols
  result = result.replace(/ {2,}/g, " ");

  return result;
}

/**
 * Recursively sanitizes all string properties in an object or array.
 */
export function sanitizeObject<T>(val: T): T {
  if (typeof val === "string") {
    return sanitizePdfText(val) as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeObject(item)) as unknown as T;
  }
  if (val !== null && typeof val === "object") {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      copy[k] = sanitizeObject(v);
    }
    return copy as T;
  }
  return val;
}
