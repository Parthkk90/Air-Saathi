"use client";

import { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { Order, Payment } from "@/lib/types";

export default function HistoryPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    fetch("/api/payments")
      .then((r) => r.json())
      .then((data) => {
        if (data.payments) setPayments(data.payments);
        if (data.orders) setOrders(data.orders);
      });
  }, []);

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-center gap-3">
        <Receipt className="h-8 w-8 text-amber-400" />
        <h1 className="text-3xl font-bold text-white">Receipts & Order History</h1>
      </div>

      {payments.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-[#121826] p-8 text-center">
          <p className="text-xl text-slate-300">No receipts yet. Complete a voice order to see it here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {payments.map((p) => {
            const order = orders.find((o) => o.id === p.orderId);
            return (
              <article
                key={p.id}
                className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">{p.shopName}</h2>
                  <span
                    className={`rounded-full px-3 py-1 text-base font-bold uppercase ${
                      p.status === "success"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : p.status === "pending"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
                <p className="text-2xl font-extrabold text-amber-400">₹{p.amountInr}</p>
                {order && (
                  <p className="text-lg text-slate-200">
                    {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                  </p>
                )}
                <p className="text-base text-slate-400">
                  TXN: {p.id} · Order: {p.orderId} · {new Date(p.createdAt).toLocaleString()}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
