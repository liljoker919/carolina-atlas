/**
 * Browser-side helpers for reading the incident snapshot in public/data/incidents/.
 */

import type { SnapshotIncident, SnapshotIndex } from "@/types";

export const SNAPSHOT_BASE = "/data/incidents";
export const DEFAULT_RANGE_DAYS = 30;

export interface SnapshotFilters {
  searchQuery: string;
  crimeType: string;
  district: string;
  /** "YYYY-MM-DD" or "" */
  dateFrom: string;
  dateTo: string;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

export const loadIndex = () => getJson<SnapshotIndex>(`${SNAPSHOT_BASE}/index.json`);
export const loadMonth = (month: string) =>
  getJson<SnapshotIncident[]>(`${SNAPSHOT_BASE}/${month}.json`);

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as "YYYY-MM-DD". */
export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Default view: the last 30 days including today. */
export function defaultDateRange(today: Date = new Date()): { dateFrom: string; dateTo: string } {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DEFAULT_RANGE_DAYS - 1));
  return { dateFrom: toDateString(from), dateTo: toDateString(today) };
}

/** "YYYY-MM" keys from `from` through `to` inclusive, limited to months listed in the index. */
export function monthsForRange(index: SnapshotIndex, from: string, to: string): string[] {
  const lo = (from || index.range.from).slice(0, 7);
  const hi = (to || index.range.to).slice(0, 7);
  return index.months.map((m) => m.month).filter((m) => m >= lo && m <= hi);
}

/** True when part of the requested range is outside the snapshot. */
export function isRangeOutsideSnapshot(index: SnapshotIndex, from: string, to: string): boolean {
  return (!!from && from < index.range.from) || (!!to && to > index.range.to);
}

/** Applies all filters together; result is sorted newest first. */
export function filterSnapshotIncidents(
  incidents: SnapshotIncident[],
  f: SnapshotFilters
): SnapshotIncident[] {
  const query = f.searchQuery.toLowerCase().trim();
  const result = incidents.filter((i) => {
    const day = i.reported_date.slice(0, 10);
    if (f.dateFrom && day < f.dateFrom) return false;
    if (f.dateTo && day > f.dateTo) return false;
    if (f.crimeType && i.crime_type !== f.crimeType) return false;
    if (f.district && i.district !== f.district) return false;
    if (query) {
      const haystack = [
        i.reported_block_address,
        i.crime_type,
        i.crime_category,
        i.crime_description,
        i.district,
        i.case_number,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  return result.sort((a, b) =>
    a.reported_date === b.reported_date ? 0 : a.reported_date < b.reported_date ? 1 : -1
  );
}
