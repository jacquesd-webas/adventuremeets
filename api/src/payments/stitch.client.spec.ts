import { StitchClient } from "./stitch.client";

describe("StitchClient", () => {
  const client = new StitchClient();
  const credentials = {
    clientId: "client-id",
    clientSecret: "client-secret",
    baseUrl: "https://express.stitch.money",
  };
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("authenticates with the organisation credentials and creates a payment link", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, data: { accessToken: "token" } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            payment: {
              id: "link-1",
              amount: 5000,
              link: "https://express.stitch.money/link",
              expireAt: "2026-12-31T00:00:00Z",
            },
          },
        }),
      }) as jest.Mock;

    await expect(
      client.createPaymentLink(credentials, {
        amount: 5000,
        payerName: "Jane",
        merchantReference: "reference-1",
      }),
    ).resolves.toEqual({
      linkId: "link-1",
      url: "https://express.stitch.money/link",
      expiresAt: "2026-12-31T00:00:00Z",
    });
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      "https://express.stitch.money/api/v1/token",
      expect.objectContaining({
        body: JSON.stringify({
          clientId: "client-id",
          clientSecret: "client-secret",
          scope: "client_paymentrequest",
        }),
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      "https://express.stitch.money/api/v1/payment-links",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer token" }),
      }),
    );
  });
});
