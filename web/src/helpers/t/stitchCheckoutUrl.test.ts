import { stitchCheckoutUrl } from "../stitchCheckoutUrl";

describe("stitchCheckoutUrl", () => {
  it("adds the registered browser return URL to a Stitch payment link", () => {
    const link = stitchCheckoutUrl(
      "https://express.stitch.money/DjbyqE",
      "https://app.adventuremeets.com",
      "payment-1",
    );
    const checkout = new URL(link);
    expect(link).toContain("redirect_url=https%3A%2F%2F");
    expect(checkout.searchParams.get("redirect_url")).toBe(
      "https://app.adventuremeets.com/payments/stitch/callback?merchantReference=payment-1",
    );
  });

  it("leaves local HTTP checkout links without a redirect", () => {
    expect(
      stitchCheckoutUrl(
        "https://express.stitch.money/DjbyqE",
        "http://localhost:5173",
        "payment-1",
      ),
    ).toBe("https://express.stitch.money/DjbyqE");
  });
});
