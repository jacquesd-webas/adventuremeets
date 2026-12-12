import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import TemplatesPage from "../TemplatesPage";

let role = "organizer";

vi.mock("../../context/authContext", () => ({
  useAuth: () => ({
    user: { id: "organizer-1", organizations: { "org-1": role } },
  }),
}));

vi.mock("../../hooks/useFetchOrganizationTemplates", () => ({
  useFetchOrganizationTemplates: () => ({
    data: [
      { id: "shared", name: "Organisation template", ownerId: null },
      { id: "own", name: "Own template", ownerId: "organizer-1" },
      ...(role === "admin"
        ? [{ id: "other", name: "Other template", ownerId: "organizer-2" }]
        : []),
    ],
    isLoading: false,
    error: null,
  }),
}));

vi.mock("../../hooks/useFetchOrganization", () => ({
  useFetchOrganization: () => ({ data: { name: "Club" } }),
}));

vi.mock("../../hooks/useDeleteTemplate", () => ({
  useDeleteTemplate: () => ({ deleteTemplateAsync: vi.fn() }),
}));

vi.mock("../../components/templates/CreateOrEditTemplateModal", () => ({
  CreateOrEditTemplateModal: ({ open }: { open: boolean }) =>
    open ? <div role="dialog">Template editor</div> : null,
}));

vi.mock("../../components/ConfirmActionDialog", () => ({
  default: () => null,
}));

vi.mock("@mui/x-data-grid", () => ({
  DataGrid: ({ rows, columns, onCellClick }: any) => {
    const actions = columns.find((column: any) => column.field === "actions");
    return (
      <div>
        {rows.map((row: any) => (
          <div
            key={row.id}
            data-testid={row.id}
            onClick={() => onCellClick({ field: "name", row })}
          >
            {row.name}
            {actions.renderCell({ row })}
          </div>
        ))}
      </div>
    );
  },
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/admin/organizations/org-1/templates"]}>
      <Routes>
        <Route
          path="/admin/organizations/:id/templates"
          element={<TemplatesPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("TemplatesPage", () => {
  it("shows shared and owned templates to an organiser, with editing limited to their own", () => {
    role = "organizer";
    renderPage();

    expect(
      screen.getByRole("button", { name: "Create template" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("own")).getByRole("button"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("shared")).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("other")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("shared"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("own"));
    expect(screen.getByRole("dialog")).toHaveTextContent("Template editor");
  });

  it("lets an admin edit another organiser's template", () => {
    role = "admin";
    renderPage();

    expect(
      within(screen.getByTestId("other")).getByRole("button"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("other"));
    expect(screen.getByRole("dialog")).toHaveTextContent("Template editor");
  });
});
