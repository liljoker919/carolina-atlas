"use client";

/**
 * CrimeExplorer — Crime Explorer for Raleigh Police Incidents.
 *
 * Reads the daily JSON snapshot in /data/incidents/ (built by
 * scripts/build-incidents-snapshot.ts from the city's `Police_Incidents` layer).
 * index.json is loaded first; month files are loaded only for the months the
 * selected date range touches. All filters (date, type, district, search) are
 * applied in the browser, and summary cards use every matching record.
 *
 * Defaults to the last 30 days, newest first. Toggle between card and table views.
 */

import { useState, useEffect, useMemo } from "react";
import type { IncidentFilters, SnapshotIncident, SnapshotIndex } from "@/types";
import {
  defaultDateRange,
  filterSnapshotIncidents,
  isRangeOutsideSnapshot,
  loadIndex,
  loadMonth,
  monthsForRange,
} from "@/lib/incidents/client";
import IncidentCard from "@/components/dashboard/IncidentCard";
import IncidentTable from "@/components/dashboard/IncidentTable";
import IncidentSummaryCards from "@/components/dashboard/IncidentSummaryCards";
import LoadingSpinner from "@/components/ui/LoadingSpinner";
import ErrorMessage from "@/components/ui/ErrorMessage";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import ComingSoon from "@/components/ui/ComingSoon";

// ── Shared Tailwind utility for every filter control ────────────────────────
const INPUT_CLS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm " +
  "focus:outline-none focus:ring-2 focus:ring-[#4B9CD3] focus:border-transparent";

// ── Local filter-control components ─────────────────────────────────────────

interface FilterSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder: string;
}

function FilterSelect({ id, label, value, onChange, options, placeholder }: FilterSelectProps) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLS}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

interface FilterDateInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function FilterDateInput({ id, label, value, onChange }: FilterDateInputProps) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLS}
      />
    </div>
  );
}

// ── Constants ────────────────────────────────────────────────────────────────

/** Rows rendered at a time; summary cards always use every matching record. */
const PAGE_SIZE = 200;

function defaultFilters(): IncidentFilters {
  return { searchQuery: "", crimeType: "", district: "", ...defaultDateRange() };
}

export default function CrimeExplorer() {
  // ── Data state ──────────────────────────────────────────────────────────
  const [index, setIndex] = useState<SnapshotIndex | null>(null);
  const [months, setMonths] = useState<Record<string, SnapshotIncident[]>>({});
  const [error, setError] = useState<string | null>(null);

  // ── UI state ────────────────────────────────────────────────────────────
  const [filters, setFilters] = useState<IncidentFilters>(defaultFilters);
  const [viewMode, setViewMode] = useState<"cards" | "table">("table");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Retry counter — incrementing triggers a re-fetch
  const [retryCount, setRetryCount] = useState(0);

  // ── Load index.json once (and on retry) ──────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    loadIndex()
      .then((data) => {
        if (!cancelled) setIndex(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load incident data. Please try again.");
        }
      });
    return () => { cancelled = true; };
  }, [retryCount]);

  // ── Load only the month files the date range needs ───────────────────────
  const neededMonths = useMemo(
    () => (index ? monthsForRange(index, filters.dateFrom, filters.dateTo) : []),
    [index, filters.dateFrom, filters.dateTo]
  );
  const missingMonths = neededMonths.filter((m) => !(m in months));
  const missingKey = missingMonths.join(",");
  // Loading until the index and every needed month file have arrived (or something failed).
  const loading = !error && (!index || missingMonths.length > 0);

  useEffect(() => {
    if (!index || missingKey === "") return;
    let cancelled = false;
    Promise.all(
      missingKey.split(",").map(async (m) => [m, await loadMonth(m)] as const)
    )
      .then((loaded) => {
        if (cancelled) return;
        setMonths((prev) => ({ ...prev, ...Object.fromEntries(loaded) }));
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load incident data. Please try again.");
      });
    return () => { cancelled = true; };
  }, [index, missingKey, retryCount]);

  // ── Apply all filters together; newest first ─────────────────────────────
  const incidents = useMemo(() => {
    const pool = neededMonths.flatMap((m) => months[m] ?? []);
    return filterSnapshotIncidents(pool, filters);
  }, [neededMonths, months, filters]);

  const outsideSnapshot = index
    ? isRangeOutsideSnapshot(index, filters.dateFrom, filters.dateTo)
    : false;

  // ── Handlers ────────────────────────────────────────────────────────────
  const handleFilterChange = (key: keyof IncidentFilters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setVisibleCount(PAGE_SIZE);
  };

  const handleReset = () => {
    setFilters(defaultFilters());
    setVisibleCount(PAGE_SIZE);
  };

  const handleRetry = () => {
    setError(null);
    setRetryCount((n) => n + 1);
  };

  // True when anything differs from the default view (last 30 days, no other filters).
  const hasActiveFilters = useMemo(() => {
    const d = defaultFilters();
    return (Object.keys(d) as (keyof IncidentFilters)[]).some((k) => filters[k] !== d[k]);
  }, [filters]);

  const visible = incidents.slice(0, visibleCount);

  return (
    <div>
      <PageHeader
        badge="Daily Snapshot"
        title="Raleigh Crime Explorer"
        subtitle="Browse police incidents reported to the Raleigh Police Department over the past 14 months. Data comes from the city's public ArcGIS service and is refreshed daily."
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        {/* ── Summary Cards ───────────────────────────────────────────── */}
        <section>
          <h2 className="text-lg font-semibold text-[#123047] mb-3">
            Summary
          </h2>
          {error ? (
            <ErrorMessage message={error} />
          ) : (
            <IncidentSummaryCards incidents={incidents} loading={loading} />
          )}
        </section>

        {/* ── Geographic View ──────────────────────────────────────────── */}
        <section>
          <ComingSoon
            title="Geographic View"
            description="An interactive map will visualize incidents by district and location. Coming in a future release."
            icon={
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
              </svg>
            }
          />
        </section>

        {/* ── Filters ─────────────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-[#123047]">
              Search &amp; Filter
            </h2>
            {hasActiveFilters && (
              <button
                onClick={handleReset}
                className="text-sm text-[#4B9CD3] hover:text-[#123047] transition-colors"
              >
                Clear all filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Search */}
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor="search">
                Search
              </label>
              <input
                id="search"
                type="text"
                placeholder="Location, crime type, case #…"
                value={filters.searchQuery}
                onChange={(e) => handleFilterChange("searchQuery", e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <FilterSelect
              id="crime-type"
              label="Crime Type"
              value={filters.crimeType}
              onChange={(v) => handleFilterChange("crimeType", v)}
              options={index?.crime_types ?? []}
              placeholder="All types"
            />

            <FilterSelect
              id="district"
              label="District"
              value={filters.district}
              onChange={(v) => handleFilterChange("district", v)}
              options={index?.districts ?? []}
              placeholder="All districts"
            />

            <FilterDateInput
              id="date-from"
              label="Date From"
              value={filters.dateFrom}
              onChange={(v) => handleFilterChange("dateFrom", v)}
            />

            <FilterDateInput
              id="date-to"
              label="Date To"
              value={filters.dateTo}
              onChange={(v) => handleFilterChange("dateTo", v)}
            />
          </div>
        </section>

        {/* ── Analytics ───────────────────────────────────────────────── */}
        <section>
          <ComingSoon
            title="Analytics"
            description="Charts and trend analysis for incidents by crime type and district will be available in a future release."
            icon={
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            }
          />
        </section>

        {/* ── Results ─────────────────────────────────────────────────── */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#123047]">
                Incidents
              </h2>
              {!loading && !error && (
                <p className="text-sm text-gray-500">
                  <span className="font-medium text-[#123047]">{incidents.length}</span>{" "}
                  {hasActiveFilters ? "matching incidents" : "incidents in the last 30 days"}
                  {visible.length < incidents.length && <> (showing the newest {visible.length})</>}
                </p>
              )}
              {!error && index && outsideSnapshot && (
                <p role="status" className="text-sm text-amber-700 mt-1">
                  Data is available from {index.range.from} to {index.range.to}. Part of the
                  selected range is outside that window.
                </p>
              )}
            </div>

            {/* View toggle */}
            <div className="flex rounded-lg border border-gray-200 overflow-hidden self-start">
              <button
                onClick={() => setViewMode("table")}
                className={`px-4 py-2 text-xs font-medium transition-colors ${
                  viewMode === "table"
                    ? "bg-[#123047] text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                }`}
                aria-pressed={viewMode === "table"}
              >
                Table
              </button>
              <button
                onClick={() => setViewMode("cards")}
                className={`px-4 py-2 text-xs font-medium transition-colors ${
                  viewMode === "cards"
                    ? "bg-[#123047] text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                }`}
                aria-pressed={viewMode === "cards"}
              >
                Cards
              </button>
            </div>
          </div>

          {loading && <LoadingSpinner label="Loading incident data…" />}

          {error && !loading && (
            <ErrorMessage
              title="Failed to load incidents"
              message={error}
              onRetry={handleRetry}
            />
          )}

          {!loading && !error && viewMode === "table" && (
            <IncidentTable incidents={visible} onReset={handleReset} />
          )}

          {!loading && !error && viewMode === "cards" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {incidents.length === 0 ? (
                <div className="col-span-full">
                  <EmptyState
                    title="No incidents found"
                    description="No incidents match your current filters. Try adjusting or clearing your search."
                    actionLabel={hasActiveFilters ? "Clear filters" : undefined}
                    onAction={hasActiveFilters ? handleReset : undefined}
                  />
                </div>
              ) : (
                visible.map((incident, idx) => (
                  <IncidentCard
                    key={`${incident.case_number ?? "no-case"}-${idx}`}
                    incident={incident}
                  />
                ))
              )}
            </div>
          )}

          {!loading && !error && visible.length < incidents.length && (
            <div className="mt-4 text-center">
              <button
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-[#123047] hover:bg-gray-50"
              >
                Show more
              </button>
            </div>
          )}
        </section>

        {/* ── Data transparency note ───────────────────────────────────── */}
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700">
          <strong>Data note:</strong> This data comes from the City of Raleigh&apos;s
          open data ArcGIS service (Police Incidents) and is saved as a daily
          snapshot{index ? <> last refreshed {index.generated_at.slice(0, 10)}</> : null}.
          Only block-level addresses are displayed. No personally identifiable
          information is shown.
        </div>
      </div>
    </div>
  );
}
