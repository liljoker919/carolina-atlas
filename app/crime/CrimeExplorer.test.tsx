import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { vi, afterEach, beforeEach } from "vitest";
import CrimeExplorer from "./CrimeExplorer";
import type { SnapshotIncident, SnapshotIndex } from "@/types";

// Fixed "today" so the default 30-day window is deterministic: 2026-11-26 … 2026-12-25.
const TODAY = new Date(2026, 11, 25, 12, 0, 0);

const inc = (over: Partial<SnapshotIncident>): SnapshotIncident => ({
  case_number: "X",
  crime_category: null,
  crime_type: "THEFT",
  crime_description: null,
  reported_block_address: "100 BLOCK MAIN ST",
  district: "Central",
  reported_date: "2026-12-20T00:00:00.000Z",
  reported_hour: null,
  reported_dayofwk: null,
  ...over,
});

const MONTH_FILES: Record<string, SnapshotIncident[]> = {
  "2026-12": [
    inc({ case_number: "D3", reported_date: "2026-12-24T00:00:00.000Z", crime_type: "ROBBERY", district: "North", reported_block_address: "300 BLOCK OAK AVE" }),
    inc({ case_number: "D2", reported_date: "2026-12-20T00:00:00.000Z" }),
    inc({ case_number: "D1", reported_date: "2026-12-02T00:00:00.000Z", district: "North" }),
  ],
  "2026-11": [
    inc({ case_number: "N2", reported_date: "2026-11-28T00:00:00.000Z", crime_type: "ASSAULT" }),
    inc({ case_number: "N1", reported_date: "2026-11-10T00:00:00.000Z" }),
  ],
  "2026-10": [inc({ case_number: "O1", reported_date: "2026-10-05T00:00:00.000Z" })],
};

const INDEX: SnapshotIndex = {
  generated_at: "2026-12-25T06:00:00.000Z",
  newest_reported_date: "2026-12-24T00:00:00.000Z",
  range: { from: "2025-11-01", to: "2026-12-24" },
  total: 6,
  months: [
    { month: "2026-10", file: "2026-10.json", count: 1 },
    { month: "2026-11", file: "2026-11.json", count: 2 },
    { month: "2026-12", file: "2026-12.json", count: 3 },
  ],
  crime_types: ["ASSAULT", "ROBBERY", "THEFT"],
  districts: ["Central", "North"],
};

function mockFetch(overrides: Record<string, () => Promise<unknown>> = {}) {
  const fn = vi.fn((url: string) => {
    if (overrides[url]) return overrides[url]();
    const body =
      url === "/data/incidents/index.json"
        ? INDEX
        : MONTH_FILES[url.replace("/data/incidents/", "").replace(".json", "")];
    return Promise.resolve({ ok: body !== undefined, status: body ? 200 : 404, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

/** Case numbers in table row order. */
const caseNumbers = () => within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => r.querySelectorAll("td")[4].textContent);

const waitForTable = () => waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());

describe("CrimeExplorer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TODAY);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows a loading spinner while fetching data", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<CrimeExplorer />);
    expect(screen.getByText("Loading incident data…")).toBeInTheDocument();
  });

  it("defaults to the last 30 days, newest first, loading only the months it needs", async () => {
    const fetchFn = mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();

    expect(screen.getByLabelText("Date From")).toHaveValue("2026-11-26");
    expect(screen.getByLabelText("Date To")).toHaveValue("2026-12-25");
    // N1 (Nov 10) and D1 is in range (Dec 2); N2 is Nov 28 → in range; N1 is out.
    expect(caseNumbers()).toEqual(["D3", "D2", "D1", "N2"]);

    const requested = fetchFn.mock.calls.map((c) => c[0]);
    expect(requested).toContain("/data/incidents/2026-12.json");
    expect(requested).toContain("/data/incidents/2026-11.json");
    expect(requested).not.toContain("/data/incidents/2026-10.json");
  });

  it("combines date, type, district and search filters", async () => {
    mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();

    fireEvent.change(screen.getByLabelText("District"), { target: { value: "North" } });
    expect(caseNumbers()).toEqual(["D3", "D1"]);

    fireEvent.change(screen.getByLabelText("Crime Type"), { target: { value: "ROBBERY" } });
    expect(caseNumbers()).toEqual(["D3"]);

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "oak ave" } });
    expect(caseNumbers()).toEqual(["D3"]);

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "nomatch" } });
    expect(screen.getByText("No incidents found")).toBeInTheDocument();
  });

  it("loads an older month when the date range reaches back to it", async () => {
    const fetchFn = mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();

    fireEvent.change(screen.getByLabelText("Date From"), { target: { value: "2026-10-01" } });
    await waitFor(() => expect(caseNumbers()).toContain("O1"));
    expect(fetchFn.mock.calls.map((c) => c[0])).toContain("/data/incidents/2026-10.json");
  });

  it("reset restores the default view", async () => {
    mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();
    expect(screen.queryByRole("button", { name: "Clear all filters" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("District"), { target: { value: "North" } });
    fireEvent.change(screen.getByLabelText("Date From"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "oak" } });
    expect(caseNumbers()).toEqual(["D3"]);

    fireEvent.click(screen.getByRole("button", { name: "Clear all filters" }));

    expect(screen.getByLabelText("District")).toHaveValue("");
    expect(screen.getByLabelText("Search")).toHaveValue("");
    expect(screen.getByLabelText("Date From")).toHaveValue("2026-11-26");
    expect(screen.getByLabelText("Date To")).toHaveValue("2026-12-25");
    expect(caseNumbers()).toEqual(["D3", "D2", "D1", "N2"]);
  });

  it("says which dates are available when the range is outside the snapshot", async () => {
    mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();

    fireEvent.change(screen.getByLabelText("Date From"), { target: { value: "2020-01-01" } });
    fireEvent.change(screen.getByLabelText("Date To"), { target: { value: "2020-01-31" } });

    expect(screen.getByText(/Data is available from 2025-11-01 to 2026-12-24/)).toBeInTheDocument();
    expect(screen.getByText("No incidents found")).toBeInTheDocument();
  });

  it("computes summary cards from all matching records, not just the rows shown (250 + 1 from November)", async () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      inc({ case_number: `M${i}`, reported_date: "2026-12-21T00:00:00.000Z" })
    );
    mockFetch({
      "/data/incidents/2026-12.json": () =>
        Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(many) }),
    });
    render(<CrimeExplorer />);
    await waitForTable();

    const totalCard = screen.getByText("Total Incidents").closest("div[class*='rounded-xl']") as HTMLElement;
    expect(within(totalCard).getByText("251")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(1 + 200);

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(within(screen.getByRole("table")).getAllByRole("row").length).toBeGreaterThan(201);
  });

  it("displays an error with a retry button when a file fails to load, then recovers", async () => {
    let fail = true;
    mockFetch({
      "/data/incidents/index.json": () =>
        fail
          ? Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) })
          : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(INDEX) }),
    });
    render(<CrimeExplorer />);

    await waitFor(() => expect(screen.getByText("Failed to load incidents")).toBeInTheDocument());
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitForTable();
    expect(screen.queryByText("Failed to load incidents")).not.toBeInTheDocument();
  });

  it("shows the empty state in cards view when nothing matches", async () => {
    mockFetch();
    render(<CrimeExplorer />);
    await waitForTable();

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "nomatch" } });
    fireEvent.click(screen.getByRole("button", { name: "Cards" }));
    expect(screen.getByText("No incidents found")).toBeInTheDocument();
  });
});
