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
      <div className="rounded-3xl border border-rose-500/40 bg-rose-950/20 p-6 text-xl text-rose-200">
        {error}
      </div>
    );
  }

  if (!payment) {
    return <p className="text-xl text-slate-300">Loading UPI Blink...</p>;
  }

  if (payment.status === "success") {
    return (
      <section className="rounded-3xl border-2 border-emerald-500/60 bg-emerald-950/25 p-6 space-y-4">
        <div className="flex items-center gap-3 text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
          <h1 className="text-3xl font-bold">Payment Confirmed</h1>
        </div>
        <p className="text-xl text-slate-100">
          <strong>{payment.shopName}</strong> · <strong>₹{payment.amountInr}</strong>
        </p>
        {payment.upiRef && (
          <p className="text-base text-slate-300">UPI Ref / UTR: {payment.upiRef}</p>
        )}
        <Link
          href="/"
          className="inline-block rounded-2xl bg-amber-500 px-6 py-3 text-lg font-bold text-slate-950"
        >
          Back to Air Saathi
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      {order && (
        <div className="rounded-2xl border border-slate-800 bg-[#121826] p-4">
          <p className="text-base text-slate-400">Order {order.id}</p>
          <p className="text-xl font-semibold text-white">
            {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
          </p>
        </div>
      )}
      <UpiBlinkCard payment={payment} onConfirmPaid={handleConfirm} busy={busy} />
    </div>
  );
}
