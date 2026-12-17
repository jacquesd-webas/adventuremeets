import { BadGatewayException, Injectable } from "@nestjs/common";

export type StitchCredentials = {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
};

@Injectable()
export class StitchClient {
  private async token(credentials: StitchCredentials): Promise<string> {
    const response = await fetch(`${credentials.baseUrl}/api/v1/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        scope: "client_paymentrequest",
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new BadGatewayException("Stitch authentication failed");
    const body = (await response.json()) as {
      success?: boolean;
      data?: { accessToken?: unknown };
    };
    const token = body.data?.accessToken;
    if (body.success !== true || typeof token !== "string" || !token) {
      throw new BadGatewayException(
        "Stitch returned an invalid token response",
      );
    }
    return token;
  }

  async createPaymentLink(
    credentials: StitchCredentials,
    input: { amount: number; payerName: string; merchantReference: string },
  ) {
    const token = await this.token(credentials);
    const response = await fetch(
      `${credentials.baseUrl}/api/v1/payment-links`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok)
      throw new BadGatewayException("Stitch payment link creation failed");
    const body = (await response.json()) as {
      success?: boolean;
      data?: {
        payment?: {
          id?: unknown;
          link?: unknown;
          amount?: unknown;
          expireAt?: unknown;
        };
      };
    };
    const payment = body.data?.payment;
    if (
      body.success !== true ||
      typeof payment?.id !== "string" ||
      typeof payment?.link !== "string" ||
      typeof payment?.expireAt !== "string" ||
      Number.isNaN(Date.parse(payment.expireAt)) ||
      Number(payment?.amount) !== input.amount
    ) {
      throw new BadGatewayException("Stitch returned an invalid payment link");
    }
    let linkUrl: URL;
    try {
      linkUrl = new URL(payment.link);
    } catch {
      throw new BadGatewayException(
        "Stitch returned an invalid payment link URL",
      );
    }
    if (
      linkUrl.protocol !== "https:" ||
      linkUrl.hostname !== "express.stitch.money"
    ) {
      throw new BadGatewayException(
        "Stitch returned an invalid payment link URL",
      );
    }
    return {
      linkId: payment.id as string,
      url: payment.link as string,
      expiresAt: payment.expireAt,
    };
  }
}
