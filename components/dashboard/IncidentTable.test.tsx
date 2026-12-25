import { render, screen } from "@testing-library/react";
import IncidentTable from "./IncidentTable";
import type { SnapshotIncident } from "@/types";

const makeIncident = (overrides: Partial<SnapshotIncident> = {}): SnapshotIncident => ({
  case_number: "2024-001",
  reported_block_address: "100 MAIN ST",
  crime_type: "THEFT",
  crime_category: null,
  crime_description: null,
  district: "2",
  reported_date: "2023-11-14T00:00:00.000Z",
  reported_hour: null,
  reported_dayofwk: null,
  ...overrides,
});

describe("IncidentTable", () => {
  it("renders table column headers", () => {
    render(<IncidentTable incidents={[makeIncident()]} />);

    expect(screen.getByText("Date/Time")).toBeInTheDocument();
    expect(screen.getByText("Crime Type")).toBeInTheDocument();
    expect(screen.getByText("Location")).toBeInTheDocument();
    expect(screen.getByText("District")).toBeInTheDocument();
    expect(screen.getByText("Case #")).toBeInTheDocument();
  });

  it("renders a row for each incident", () => {
    const incidents = [
      makeIncident({ case_number: "A-1", crime_type: "THEFT", reported_block_address: "100 MAIN ST" }),
      makeIncident({ case_number: "A-2", crime_type: "ASSAULT", reported_block_address: "200 ELM ST" }),
    ];
    render(<IncidentTable incidents={incidents} />);

    expect(screen.getByText("THEFT")).toBeInTheDocument();
    expect(screen.getByText("100 MAIN ST")).toBeInTheDocument();
    expect(screen.getByText("ASSAULT")).toBeInTheDocument();
    expect(screen.getByText("200 ELM ST")).toBeInTheDocument();
  });

  it("renders '—' for missing reported_block_address", () => {
    const incident = makeIncident({ reported_block_address: null });
    render(<IncidentTable incidents={[incident]} />);

    const caseCell = screen.getByText(incident.case_number!);
    const row = caseCell.closest("tr");
    expect(row).not.toBeNull();

    const cells = row?.querySelectorAll("td");
    expect(cells).toHaveLength(5);
    expect(cells?.[2]).toHaveTextContent("—");
  });

  it("renders 'Unknown' when crime_type is missing", () => {
    render(<IncidentTable incidents={[makeIncident({ crime_type: null })]} />);

    expect(screen.getByText("Unknown")).toBeInTheDocument();
  });

  it("shows empty state message when incidents array is empty", () => {
    render(<IncidentTable incidents={[]} />);

    expect(
      screen.getByText("No incidents found")
    ).toBeInTheDocument();
  });

  it("does not render the table when incidents array is empty", () => {
    render(<IncidentTable incidents={[]} />);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
