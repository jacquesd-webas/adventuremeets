import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OriginTag } from "../OriginTag";

describe("OriginTag", () => {
  it.each([
    ["I", "Was invited", "MuiChip-colorInfo"],
    ["S", "Signed up", "MuiChip-colorSuccess"],
    ["W", "Walk-in", "MuiChip-colorWarning"],
    ["M", "Manually added", "MuiChip-colorError"],
  ])(
    "shows %s with its color and tooltip",
    async (origin, label, colorClass) => {
      const user = userEvent.setup();
      render(<OriginTag origin={origin} />);
      const chip = screen.getByText(origin).closest(".MuiChip-root");
      expect(chip).toHaveClass(colorClass);
      expect(chip).toHaveStyle({
        width: "2em",
        height: "2em",
        fontSize: "inherit",
      });
      if (origin === "W")
        expect(chip).toHaveStyle({ backgroundColor: "#fdd835" });
      await user.hover(chip!);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(label);
    },
  );
});
