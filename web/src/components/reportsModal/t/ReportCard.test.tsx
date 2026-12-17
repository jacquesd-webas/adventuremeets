import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ReportCard } from "../ReportCard";

describe("ReportCard", () => {
  it.each([
    ["attendees", "All attendance report"],
    ["meets", "Meet reports"],
    ["members", "Member summary"],
    ["payments", "Payments report"],
    ["audit-log", "Audit Log"],
  ] as const)("links to the %s report", (type, title) => {
    render(
      <MemoryRouter>
        <ReportCard type={type} />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: new RegExp(title) }),
    ).toHaveAttribute("href", `/admin/reports/${type}`);
  });
});
