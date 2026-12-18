import {
  payfastAmountCents,
  payfastParamString,
  payfastSignature,
  verifyPayfastSignature,
} from "./payfast-checkout";

describe("PayFast checkout signing", () => {
  it("signs fields in checkout order with form encoding", () => {
    const fields = {
      merchant_id: "10000100",
      merchant_key: "key",
      item_name: "Mountain * walk",
      amount: "100.00",
    };
    expect(payfastParamString(fields)).toBe(
      "merchant_id=10000100&merchant_key=key&item_name=Mountain+%2A+walk&amount=100.00",
    );
    const signature = payfastSignature(fields, "secret phrase");
    expect(
      verifyPayfastSignature({ ...fields, signature }, "secret phrase"),
    ).toBe(true);
    expect(
      verifyPayfastSignature(
        { ...fields, amount: "200.00", signature },
        "secret phrase",
      ),
    ).toBe(false);
  });

  it("accepts only exact cent values", () => {
    expect(payfastAmountCents("100.25")).toBe(10025);
    expect(payfastAmountCents("100.2")).toBeNull();
    expect(payfastAmountCents("1e3")).toBeNull();
  });
});
