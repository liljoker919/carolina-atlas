import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import Navbar from "./Navbar";
import Footer from "./Footer";
import sitemap from "@/app/sitemap";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

describe("navigation excludes Community Reports", () => {
  it("Navbar", () => {
    render(<Navbar />);
    expect(screen.queryByText("Community Reports")).not.toBeInTheDocument();
    expect(screen.getAllByText("Schools").length).toBeGreaterThan(0);
  });

  it("Footer", () => {
    render(<Footer />);
    expect(screen.queryByText("Community Reports")).not.toBeInTheDocument();
    expect(screen.getByText("Demographics")).toBeInTheDocument();
  });

  it("sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls.some((u) => u.includes("community-reports"))).toBe(false);
    expect(urls).toContain("https://carolina-atlas.com/schools");
  });
});
