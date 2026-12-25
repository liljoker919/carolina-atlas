import { render, screen } from "@testing-library/react";
import AboutPage from "./page";

function sourceCard(name: RegExp) {
  return screen.getByText(name).closest("div")!.parentElement as HTMLElement;
}

describe("AboutPage data sources", () => {
  it("has no 'Coming Soon' labels", () => {
    render(<AboutPage />);
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it.each([/NC Department of Public Instruction/, /US Census Bureau/])(
    "marks %s as Live",
    (name) => {
      render(<AboutPage />);
      expect(sourceCard(name)).toHaveTextContent("Live");
    }
  );

  it("does not list NC SBI", () => {
    render(<AboutPage />);
    expect(screen.queryByText(/NC SBI/)).not.toBeInTheDocument();
  });

  it("links to the Police_Incidents layer, not the daily layer", () => {
    render(<AboutPage />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(
      "https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Police_Incidents/FeatureServer/0"
    );
    expect(hrefs.join(" ")).not.toContain("Daily_Police_Incidents");
  });
});
