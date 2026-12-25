/**
 * Pure logic for building the daily Crime Explorer snapshot from the Raleigh
 * `Police_Incidents` ArcGIS layer. Used by scripts/build-incidents-snapshot.ts.
 *
 * Privacy: requests use an explicit field allowlist (never `outFields=*`) and
 * `returnGeometry=false`, so latitude/longitude are never requested, held or written.
 */

import type { ArcGISErrorBody, SnapshotIncident, SnapshotIndex } from "@/types";

export const SOURCE_URL =
  "https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Police_Incidents/FeatureServer/0/query";

/** The only fields requested from ArcGIS and written to the snapshot. */
export const SNAPSHOT_FIELDS = [
  "case_number",
  "crime_category",
  "crime_type",
  "crime_description",
  "reported_block_address",
  "district",
  "reported_date",
  "reported_hour",
  "reported_dayofwk",
] as const;

/** Current month plus this many previous months. */
export const MONTHS_BACK = 13;
/** Layer maxRecordCount. */
export const PAGE_SIZE = 5000;
/** Safety cap: ~500k records. Exceeding it is an error, never a silent truncation. */
export const MAX_PAGES = 100;

export class SnapshotError extends Error {}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM" keys for the window, oldest first (14 entries). Uses UTC. */
export function snapshotMonths(now: Date): string[] {
  const months: string[] = [];
  for (let i = MONTHS_BACK; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  }
  return months;
}

/** WHERE clause using a date literal (ArcGIS rejects epoch numbers here). */
export function buildWhereClause(months: string[]): string {
  return `reported_date >= DATE '${months[0]}-01'`;
}

function cleanString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" || trimmed.toUpperCase() === "NULL" ? null : trimmed;
}

/**
 * Converts one ArcGIS attributes object to a SnapshotIncident, copying only
 * allowlisted fields. Returns null (malformed) when attributes are not an
 * object or reported_date is missing/invalid.
 */
export function normalizeRecord(attributes: unknown): SnapshotIncident | null {
  if (typeof attributes !== "object" || attributes === null) return null;
  const a = attributes as Record<string, unknown>;

  const epoch = typeof a.reported_date === "number" ? a.reported_date : NaN;
  if (!Number.isFinite(epoch)) return null;
  const date = new Date(epoch);
  const year = date.getUTCFullYear();
  if (Number.isNaN(date.getTime()) || year < 2000 || year > 2100) return null;

  const hour = a.reported_hour == null || a.reported_hour === "" ? NaN : Number(a.reported_hour);

  return {
    case_number: cleanString(a.case_number),
    crime_category: cleanString(a.crime_category),
    crime_type: cleanString(a.crime_type),
    crime_description: cleanString(a.crime_description),
    reported_block_address: cleanString(a.reported_block_address),
    district: cleanString(a.district),
    reported_date: date.toISOString(),
    reported_hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null,
    reported_dayofwk: cleanString(a.reported_dayofwk),
  };
}

type FetchLike = (url: string) => Promise<Response>;

/**
 * Pages through every record matching `where`. Throws SnapshotError on HTTP
 * failure, an ArcGIS error body (even with HTTP 200), or a missing `features` array.
 * Returns raw attribute objects.
 */
export async function fetchAllRecords(
  where: string,
  fetchImpl: FetchLike = (url) => fetch(url)
): Promise<unknown[]> {
  const records: unknown[] = [];
  let offset = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      where,
      outFields: SNAPSHOT_FIELDS.join(","),
      returnGeometry: "false",
      orderByFields: "OBJECTID ASC",
      resultOffset: String(offset),
      resultRecordCount: String(PAGE_SIZE),
      f: "json",
    });

    let res: Response;
    try {
      res = await fetchImpl(`${SOURCE_URL}?${params.toString()}`);
    } catch (err) {
      throw new SnapshotError(`Upstream request failed: ${(err as Error).message}`);
    }
    if (!res.ok) throw new SnapshotError(`Upstream returned HTTP ${res.status}`);

    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new SnapshotError("Upstream returned a non-JSON response");
    }

    if (typeof body === "object" && body !== null && "error" in body) {
      const err = (body as ArcGISErrorBody).error;
      throw new SnapshotError(`ArcGIS error ${err?.code ?? "?"}: ${err?.message ?? "unknown"}`);
    }

    const features = (body as { features?: unknown })?.features;
    if (!Array.isArray(features)) throw new SnapshotError("Upstream response has no features array");

    for (const f of features) {
      records.push((f as { attributes?: unknown })?.attributes);
    }

    if (!(body as { exceededTransferLimit?: boolean }).exceededTransferLimit) return records;
    if (features.length === 0) throw new SnapshotError("Upstream reported more data but returned an empty page");
    offset += features.length;
  }

  throw new SnapshotError(`Gave up after ${MAX_PAGES} pages; refusing to write a truncated snapshot`);
}

export interface SnapshotResult {
  /** month key → records, newest first. Contains every month in the window. */
  files: Map<string, SnapshotIncident[]>;
  index: SnapshotIndex;
  skipped: { malformed: number; outsideWindow: number };
}

function compareNewestFirst(a: SnapshotIncident, b: SnapshotIncident): number {
  if (a.reported_date !== b.reported_date) return a.reported_date < b.reported_date ? 1 : -1;
  return (b.case_number ?? "").localeCompare(a.case_number ?? "");
}

/** Normalizes, buckets by month and builds the index. Throws if no valid records remain. */
export function buildSnapshot(rawRecords: unknown[], now: Date): SnapshotResult {
  const months = snapshotMonths(now);
  const files = new Map<string, SnapshotIncident[]>(months.map((m) => [m, []]));
  const skipped = { malformed: 0, outsideWindow: 0 };
  const types = new Set<string>();
  const districts = new Set<string>();
  let newest: string | null = null;
  let total = 0;

  for (const raw of rawRecords) {
    const record = normalizeRecord(raw);
    if (!record) {
      skipped.malformed++;
      continue;
    }
    const bucket = files.get(record.reported_date.slice(0, 7));
    if (!bucket) {
      skipped.outsideWindow++;
      continue;
    }
    bucket.push(record);
    total++;
    if (record.crime_type) types.add(record.crime_type);
    if (record.district) districts.add(record.district);
    if (newest === null || record.reported_date > newest) newest = record.reported_date;
  }

  if (total === 0 || newest === null) {
    throw new SnapshotError("No valid records in the upstream response; refusing to overwrite the snapshot");
  }

  for (const list of files.values()) list.sort(compareNewestFirst);

  return {
    files,
    skipped,
    index: {
      generated_at: now.toISOString(),
      newest_reported_date: newest,
      range: { from: `${months[0]}-01`, to: newest.slice(0, 10) },
      total,
      months: months.map((month) => ({ month, file: `${month}.json`, count: files.get(month)!.length })),
      crime_types: [...types].sort(),
      districts: [...districts].sort(),
    },
  };
}
