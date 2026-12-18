import { createHash, timingSafeEqual } from "crypto";

export type PayfastFields = Record<string, string>;

function formEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(
      /[!'()*~]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    .replace(/%20/g, "+");
}

export function payfastParamString(fields: PayfastFields): string {
  return Object.entries(fields)
    .filter(([key, value]) => key !== "signature" && value !== "")
    .map(([key, value]) => `${formEncode(key)}=${formEncode(value)}`)
    .join("&");
}

export function payfastSignature(
  fields: PayfastFields,
  passphrase: string,
): string {
  const params = payfastParamString(fields);
  const suffix = passphrase ? `&passphrase=${formEncode(passphrase)}` : "";
  return createHash("md5")
    .update(params + suffix)
    .digest("hex");
}

export function verifyPayfastSignature(
  fields: PayfastFields,
  passphrase: string,
): boolean {
  if (!/^[a-f0-9]{32}$/i.test(fields.signature ?? "")) return false;
  const actual = Buffer.from(fields.signature.toLowerCase(), "hex");
  const expected = Buffer.from(payfastSignature(fields, passphrase), "hex");
  return timingSafeEqual(actual, expected);
}

export function payfastAmountCents(value: string): number | null {
  if (!/^(0|[1-9]\d*)\.\d{2}$/.test(value)) return null;
  const [whole, fraction] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(cents) ? cents : null;
}
