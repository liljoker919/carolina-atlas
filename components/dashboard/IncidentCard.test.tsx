import { render, screen } from "@testing-library/react";
import IncidentCard from "./IncidentCard";
import type { SnapshotIncident } from "@/types";

const baseIncident: SnapshotIncident = {
  case_number: "2024-001",
  reported_block_address: "100 MAIN ST",
  crime_type: "THEFT",
  crime_category: "PROPERTY",
  crime_description: null,
  district: "2",
  reported_date: "2024-03-05T00:00:00.000Z",
  reported_hour: 15,
  reported_dayofwk: "Tuesday",
};

describe("IncidentCard", () => {
  it("renders the crime type badge", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("THEFT")).toBeInTheDocument();
  });

  it("renders the location", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("100 MAIN ST")).toBeInTheDocument();
  });

  it("renders the crime category", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("PROPERTY")).toBeInTheDocument();
  });

  it("renders the district", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("District 2")).toBeInTheDocument();
  });

  it("renders the reported date and hour", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("Mar 5, 2024, 3 PM")).toBeInTheDocument();
  });

  it("renders the case number", () => {
    render(<IncidentCard incident={baseIncident} />);

    expect(screen.getByText("Case #2024-001")).toBeInTheDocument();
  });

  it("renders 'Unknown' when crime_type is missing", () => {
    const incident: SnapshotIncident = { ...baseIncident, crime_type: null };
    render(<IncidentCard incident={incident} />);

    expect(screen.getByText("Unknown")).toBeInTheDocument();
  });

  it("renders 'Location unavailable' when reported_block_address is missing", () => {
    const incident: SnapshotIncident = { ...baseIncident, reported_block_address: null };
    render(<IncidentCard incident={incident} />);

    expect(screen.getByText("Location unavailable")).toBeInTheDocument();
  });

  it("does not render district when district is missing", () => {
    const incident: SnapshotIncident = { ...baseIncident, district: null };
    render(<IncidentCard incident={incident} />);

    expect(screen.queryByText(/District/)).not.toBeInTheDocument();
  });

  it("does not render case number row when case_number is missing", () => {
    const incident: SnapshotIncident = { ...baseIncident, case_number: null };
    render(<IncidentCard incident={incident} />);

    expect(screen.queryByText(/Case #/)).not.toBeInTheDocument();
  });

  it("does not render crime category when crime_category is missing", () => {
    const incident: SnapshotIncident = { ...baseIncident, crime_category: null };
    render(<IncidentCard incident={incident} />);

    expect(screen.queryByText("PROPERTY")).not.toBeInTheDocument();
  });
});
