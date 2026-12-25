import { mkdtemp, readFile, readdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PAGE_SIZE,
  SNAPSHOT_FIELDS,
  buildSnapshot,
  fetchAllRecords,
  normalizeRecord,
  snapshotMonths,
} from "../lib/incidents/snapshot";
import { generateSnapshot } from "./build-incidents-snapshot";

const NOW = new Date("2026-12-25T10:00:00Z");

const attrs = (over: Record<string, unknown> = {}) => ({
  case_number: "P1",
  crime_category: "LARCENY",
  crime_type: "THEFT",
  crime_description: "Shoplifting",
  reported_block_address: "100 BLOCK MAIN ST",
  district: "Central",
  reported_date: Date.UTC(2026, 11, 24, 0, 0, 0),
  reported_hour: 15,
  reported_dayofwk: "Thursday",
  latitude: 35.78,
  longitude: -78.64,
  ...over,
});

const json = (body: unknown, ok = true, status = 200) =>
  ({ ok, status, json: async () => body }) as unknown as Response;
const page = (records: unknown[], more = false) =>
  json({ features: records.map((attributes) => ({ attributes })), exceededTransferLimit: more });

describe("snapshotMonths", () => {
  it("returns the current month and the 13 before it, oldest first", () => {
    const m = snapshotMonths(NOW);
    expect(m).toHaveLength(14);
    expect(m[0]).toBe("2025-11");
    expect(m[13]).toBe("2026-12");
  });
});

describe("normalizeRecord", () => {
  it("keeps only allowlisted fields and drops coordinates", () => {
    const r = normalizeRecord(attrs())!;
    expect(Object.keys(r).sort()).toEqual([...SNAPSHOT_FIELDS].sort());
    expect(JSON.stringify(r)).not.toMatch(/latitude|longitude/);
    expect(r.reported_date).toBe("2026-12-24T00:00:00.000Z");
  });

  it("writes missing and NULL values as null", () => {
    const r = normalizeRecord(attrs({ district: "NULL", crime_type: "  ", case_number: undefined, reported_hour: null }))!;
    expect(r.district).toBeNull();
    expect(r.crime_type).toBeNull();
    expect(r.case_number).toBeNull();
    expect(r.reported_hour).toBeNull();
  });

  it("returns null for malformed records", () => {
    expect(normalizeRecord(null)).toBeNull();
    expect(normalizeRecord("x")).toBeNull();
    expect(normalizeRecord(attrs({ reported_date: null }))).toBeNull();
    expect(normalizeRecord(attrs({ reported_date: "yesterday" }))).toBeNull();
  });
});

describe("fetchAllRecords", () => {
  it("pages until exceededTransferLimit is false and requests only allowlisted fields", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(page([attrs({ case_number: "A" }), attrs({ case_number: "B" })], true))
      .mockResolvedValueOnce(page([attrs({ case_number: "C" })]));
    const out = await fetchAllRecords("reported_date >= DATE '2025-11-01'", fetchImpl);
    expect(out).toHaveLength(3);

    const first = new URL(fetchImpl.mock.calls[0][0]);
    const second = new URL(fetchImpl.mock.calls[1][0]);
    expect(first.searchParams.get("outFields")).toBe(SNAPSHOT_FIELDS.join(","));
    expect(first.searchParams.get("outFields")).not.toMatch(/\*|latitude|longitude/);
    expect(first.searchParams.get("returnGeometry")).toBe("false");
    expect(first.searchParams.get("resultRecordCount")).toBe(String(PAGE_SIZE));
    expect(first.searchParams.get("where")).toBe("reported_date >= DATE '2025-11-01'");
    expect(first.searchParams.get("resultOffset")).toBe("0");
    expect(second.searchParams.get("resultOffset")).toBe("2");
  });

  it("throws on an ArcGIS error body returned with HTTP 200", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ error: { code: 400, message: "Bad where" } }));
    await expect(fetchAllRecords("1=1", fetchImpl)).rejects.toThrow(/ArcGIS error 400/);
  });

  it("throws on HTTP errors, network errors and missing features", async () => {
    await expect(fetchAllRecords("1=1", async () => json({}, false, 500))).rejects.toThrow(/HTTP 500/);
    await expect(
      fetchAllRecords("1=1", async () => {
        throw new Error("offline");
      })
    ).rejects.toThrow(/offline/);
    await expect(fetchAllRecords("1=1", async () => json({}))).rejects.toThrow(/no features/);
  });

  it("throws when the server claims more data but returns an empty page", async () => {
    await expect(fetchAllRecords("1=1", async () => page([], true))).rejects.toThrow(/empty page/);
  });
});

describe("buildSnapshot", () => {
  it("buckets by month, sorts newest first and builds the index", () => {
    const s = buildSnapshot(
      [
        attrs({ case_number: "old", reported_date: Date.UTC(2026, 10, 3) }),
        attrs({ case_number: "new", reported_date: Date.UTC(2026, 11, 24), district: "North", crime_type: "ASSAULT" }),
        attrs({ case_number: "mid", reported_date: Date.UTC(2026, 11, 2) }),
      ],
      NOW
    );
    expect(s.files.get("2026-12")!.map((r) => r.case_number)).toEqual(["new", "mid"]);
    expect(s.files.get("2026-11")).toHaveLength(1);
    expect(s.files.get("2026-01")).toEqual([]);
    expect(s.index.total).toBe(3);
    expect(s.index.months).toHaveLength(14);
    expect(s.index.months.find((m) => m.month === "2026-12")!.count).toBe(2);
    expect(s.index.crime_types).toEqual(["ASSAULT", "THEFT"]);
    expect(s.index.districts).toEqual(["Central", "North"]);
    expect(s.index.newest_reported_date).toBe("2026-12-24T00:00:00.000Z");
    expect(s.index.generated_at).toBe(NOW.toISOString());
    expect(s.index.range).toEqual({ from: "2025-11-01", to: "2026-12-24" });
  });

  it("counts malformed and out-of-window records as skipped", () => {
    const s = buildSnapshot(
      [attrs(), attrs({ reported_date: null }), attrs({ reported_date: Date.UTC(2020, 0, 1) })],
      NOW
    );
    expect(s.skipped).toEqual({ malformed: 1, outsideWindow: 1 });
    expect(s.index.total).toBe(1);
  });

  it("throws when there are no valid records", () => {
    expect(() => buildSnapshot([], NOW)).toThrow(/No valid records/);
    expect(() => buildSnapshot([attrs({ reported_date: null })], NOW)).toThrow(/No valid records/);
  });
});

describe("generateSnapshot", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "incidents-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("writes month files and index.json, and removes aged-out months", async () => {
    await writeFile(path.join(dir, "2020-01.json"), "[]");
    await generateSnapshot({ outDir: dir, now: NOW, fetchImpl: async () => page([attrs()]), log: () => {} });

    const files = (await readdir(dir)).sort();
    expect(files).toHaveLength(15);
    expect(files).toContain("index.json");
    expect(files).not.toContain("2020-01.json");
    const month = JSON.parse(await readFile(path.join(dir, "2026-12.json"), "utf8"));
    expect(month).toHaveLength(1);
    expect(Object.keys(month[0])).not.toContain("latitude");
  });

  it.each([
    ["an ArcGIS error body", async () => json({ error: { code: 500, message: "boom" } })],
    ["an HTTP failure", async () => json({}, false, 503)],
    ["an empty result", async () => page([])],
  ])("rejects and leaves existing files untouched on %s", async (_name, fetchImpl) => {
    await writeFile(path.join(dir, "index.json"), "ORIGINAL");
    await writeFile(path.join(dir, "2026-12.json"), "ORIGINAL");

    await expect(generateSnapshot({ outDir: dir, now: NOW, fetchImpl, log: () => {} })).rejects.toThrow();

    expect(await readFile(path.join(dir, "index.json"), "utf8")).toBe("ORIGINAL");
    expect(await readFile(path.join(dir, "2026-12.json"), "utf8")).toBe("ORIGINAL");
    expect((await readdir(dir)).sort()).toEqual(["2026-12.json", "index.json"]);
  });
});
