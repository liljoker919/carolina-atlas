/**
 * Shared utility functions for Carolina Atlas
 */

/** ArcGIS null-sentinel strings that should never surface as real field values. */
export const NULL_SENTINELS = new Set(["NULL", "null", "N/A", "UNKNOWN"]);

/**
 * Returns a display-safe crime type string.
 * Trims whitespace and replaces ArcGIS null-sentinel values with "Unknown".
 */
export function sanitizeCrimeType(value: string | null | undefined): string {
  const cleaned = value?.trim();
  return !cleaned || NULL_SENTINELS.has(cleaned) ? "Unknown" : cleaned;
}

/**
 * Formats an epoch millisecond timestamp to a human-readable date/time string.
 * Returns "N/A" for falsy values.
 */
export function formatDateTime(epochMs: number | undefined | null): string {
  if (!epochMs) return "N/A";
  return new Date(epochMs).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Formats a snapshot `reported_date` (ISO UTC string) and optional hour (0-23)
 * for display, e.g. "Dec 24, 2026, 3 PM". Always formats in UTC so the calendar
 * day matches the date filters. Returns "Unknown" when the date is missing/invalid.
 */
export function formatIncidentDate(iso: string | null | undefined, hour?: number | null): string {
  if (!iso) return "Unknown";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  const date = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  if (hour == null || !Number.isInteger(hour) || hour < 0 || hour > 23) return date;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${date}, ${h12} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * Formats an epoch millisecond timestamp to a date-only string (YYYY-MM-DD)
 * using the runtime's **local** timezone.
 * Returns "" for falsy values — useful for <input type="date"> default values.
 *
 * NOTE: Intentionally avoids toISOString() which always returns a UTC date
 * and would show the wrong calendar day for users in western-hemisphere timezones.
 */
export function formatDateInput(epochMs: number | undefined | null): string {
  if (!epochMs) return "";
  const d = new Date(epochMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a "YYYY-MM-DD" date string as **local-timezone** midnight,
 * returning the corresponding epoch milliseconds.
 *
 * NOTE: `new Date("YYYY-MM-DD")` always parses as UTC midnight per the
 * ECMAScript spec, which is incorrect when the intent is a user-entered
 * local date. Using `new Date(year, month, day)` (no timezone suffix) uses
 * the runtime's local timezone — matching what the user typed in a date input.
 */
export function localDateToMs(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day).getTime();
}

/**
 * Capitalizes the first letter of each word (title case).
 */
export function toTitleCase(str: string | undefined | null): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Returns the top N entries from a Map<string, number> sorted by count (descending).
 */
export function topN(
  map: Map<string, number>,
  n: number
): Array<{ label: string; count: number }> {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, count]) => ({ label, count }));
}

/**
 * Returns a badge color class based on crime category string.
 * Uses a simple heuristic; expand as needed.
 */
export function getCrimeBadgeColor(crimeType: string | null | undefined): string {
  const type = crimeType?.toUpperCase() ?? "";
  if (type.includes("HOMICIDE") || type.includes("ASSAULT") || type.includes("ROBBERY")) {
    return "bg-red-100 text-red-800";
  }
  if (type.includes("THEFT") || type.includes("BURGLARY") || type.includes("LARCENY")) {
    return "bg-amber-100 text-amber-800";
  }
  if (type.includes("DRUG") || type.includes("NARCOTIC")) {
    return "bg-purple-100 text-purple-800";
  }
  if (type.includes("TRAFFIC") || type.includes("DWI") || type.includes("DUI")) {
    return "bg-blue-100 text-blue-800";
  }
  return "bg-gray-100 text-gray-700";
}
