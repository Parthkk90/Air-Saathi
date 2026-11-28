import { UpiLinks } from "./types";

export function buildUpiLinks(input: {
  upiId: string;
  shopName: string;
  amountInr: number;
  orderId: string;
}): UpiLinks {
  const params = new URLSearchParams({
    pa: input.upiId.trim(),
    pn: input.shopName.trim(),
    am: input.amountInr.toFixed(2),
    cu: "INR",
    tn: `Air Saathi ${input.orderId}`,
  });

  const query = params.toString();
  return {
    generic: `upi://pay?${query}`,
    gpay: `tez://upi/pay?${query}`,
    phonepe: `phonepe://pay?${query}`,
    paytm: `paytmmp://pay?${query}`,
  };
}
