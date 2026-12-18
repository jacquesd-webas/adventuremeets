export function stitchCheckoutUrl(
  link: string,
  origin: string,
  paymentId: string,
) {
  const url = new URL(link);
  if (url.protocol !== "https:" || url.hostname !== "express.stitch.money") {
    throw new Error("Invalid Stitch payment link");
  }
  if (new URL(origin).protocol === "https:") {
    const callbackUrl = new URL("/payments/stitch/callback", origin);
    callbackUrl.searchParams.set("merchantReference", paymentId);
    url.searchParams.set("redirect_url", callbackUrl.toString());
  }
  return url.toString();
}
