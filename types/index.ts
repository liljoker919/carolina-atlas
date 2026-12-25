/**
 * TypeScript interfaces and types for Carolina Atlas
 * Covers police incidents, school data, demographics, and shared UI types
 */

// ─── Police Incident Types ─────────────────────────────────────────────────

/**
 * One incident as stored in the daily snapshot (public/data/incidents/YYYY-MM.json).
 *
 * Privacy: only these fields are ever written. There is deliberately no
 * latitude/longitude, and addresses are block-level. Missing or NULL upstream
 * values are stored as null and displayed as "Unknown" or a dash.
 */
export interface SnapshotIncident {
  case_number: string | null;
  crime_category: string | null;
  crime_type: string | null;
  crime_description: string | null;
  reported_block_address: string | null;
  district: string | null;
  /** ISO 8601 UTC timestamp (always present; records without a date are skipped). */
  reported_date: string;
  /** Hour of day, 0-23. */
  reported_hour: number | null;
  reported_dayofwk: string | null;
}

export interface SnapshotMonthEntry {
  /** "YYYY-MM" */
  month: string;
  /** File name relative to /data/incidents/, e.g. "2026-12.json" */
  file: string;
  count: number;
}

/** Shape of public/data/incidents/index.json. */
export interface SnapshotIndex {
  generated_at: string;
  /** Newest reported_date in the snapshot, or null if empty. */
  newest_reported_date: string | null;
  /** Inclusive "YYYY-MM-DD" range of dates the snapshot covers. */
  range: { from: string; to: string };
  total: number;
  months: SnapshotMonthEntry[];
  crime_types: string[];
  districts: string[];
}

/**
 * Shape of an ArcGIS REST API error response (returned with HTTP 200).
 * Always check for this before accessing `features`.
 */
export interface ArcGISErrorBody {
  error: {
    code: number;
    message: string;
    details?: string[];
  };
}

// ─── Filter / Search Types ────────────────────────────────────────────────

export interface IncidentFilters {
  searchQuery: string;
  crimeType: string;
  district: string;
  dateFrom: string;
  dateTo: string;
}

// ─── Statistics / Dashboard Types ────────────────────────────────────────

export interface StatCardData {
  label: string;
  value: string | number;
  trend?: string;
  trendUp?: boolean;
  icon?: string;
}

export interface FeaturedInsight {
  title: string;
  description: string;
  badge: string;
  badgeColor: string;
  link?: string;
}

// ─── API Error Types ─────────────────────────────────────────────────────

/**
 * Standard error envelope returned by every Carolina Atlas API route.
 *
 * @example
 *   { "error": { "message": "...", "code": "VALIDATION_ERROR", "status": 400 } }
 */
export interface ApiErrorResponse {
  error: {
    message: string;
    code: string;
    status: number;
  };
}

// ─── Navigation Types ────────────────────────────────────────────────────

export interface NavItem {
  label: string;
  href: string;
  icon?: string;
  badge?: string;
}
