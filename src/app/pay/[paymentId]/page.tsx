"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { UpiBlinkCard } from "@/components/UpiBlinkCard";
import { Order, Payment } from "@/lib/types";

export default function UpiBlinkPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const { paymentId } = use(params);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/payments?paymentId=${encodeURIComponent(paymentId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(data.error);
        if (data.payment) setPayment(data.payment);
        if (data.order) setOrder(data.order);
      })
      .catch(() => setError("Could not load payment."));
  }, [paymentId]);

  const handleConfirm = async (upiRef?: string) => {
    if (!payment?.approvalToken) return;
    setBusy(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve",
          paymentId: payment.id,
          approvalToken: payment.approvalToken,
          upiRef,
        }),
      });
      const data = await res.json();
      if (data.payment) setPayment(data.payment);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="rounded-[16px] bg-white p-6 text-lg font-medium text-[#ff3b30] shadow-sm">
        {error}
      </div>
    );
  }

  if (!payment) {
    return <p className="text-lg text-[#6e6e73]">Loading UPI Blink...</p>;
  }

  if (payment.status === "success") {
    return (
      <section className="rise rounded-[20px] bg-white p-6 space-y-4 shadow-[0_2px_12px_rgba(0,0,0,0.05)]">
        <div className="flex items-center gap-2.5 text-[#34c759]">
          <CheckCircle2 className="h-8 w-8" />
          <h1 className="text-2xl font-bold text-black">Payment Confirmed</h1>
        </div>
        <p className="text-lg text-black">
          <strong>{payment.shopName}</strong> · <strong>₹{payment.amountInr}</strong>
        </p>
        {payment.upiRef && (
          <p className="text-sm text-[#6e6e73]">UPI Ref / UTR: {payment.upiRef}</p>
        )}
        <Link
          href="/"
          className="pressable inline-block rounded-full bg-black px-6 py-3 text-base font-semibold text-white"
        >
          Back to Air Saathi
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      {order && (
        <div className="rounded-[16px] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium text-[#6e6e73]">Order {order.id}</p>
          <p className="text-lg font-semibold text-black">
            {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
          </p>
        </div>
      )}
      <UpiBlinkCard payment={payment} onConfirmPaid={handleConfirm} busy={busy} />
    </div>
  );
}
