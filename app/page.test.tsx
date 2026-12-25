import { render, screen, within } from "@testing-library/react";
import HomePage from "./page";

describe("HomePage status labels", () => {
  it("has no 'Coming Soon' badges", () => {
    render(<HomePage />);
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it.each(["School Performance Dashboard", "Demographics & Census Data"])(
    "marks the %s card as Live",
    (title) => {
      render(<HomePage />);
      const card = screen.getByText(title).closest("div") as HTMLElement;
      expect(within(card).getByText("Live")).toBeInTheDocument();
    }
  );

  it("counts the three live datasets", () => {
    render(<HomePage />);
    const card = screen.getByText("Public Datasets").closest("div")!.parentElement!;
    expect(within(card).getByText("3")).toBeInTheDocument();
  });
});
