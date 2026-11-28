"use client";

import { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { Bot, getShopBot } from "@/components/Bot";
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
    <div className="space-y-5 pb-16">
      <div className="flex items-center gap-2.5">
        <Receipt className="h-6 w-6 text-black" />
        <h1 className="text-2xl font-bold tracking-tight text-black">Receipts</h1>
      </div>

      {payments.length === 0 ? (
        <div className="rounded-[16px] bg-white p-8 text-center shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <p className="text-base text-[#6e6e73]">
            No receipts yet. Complete a voice or UPI Blink order to see it here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#c6c6c8]/50 rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          {payments.map((p) => {
            const order = orders.find((o) => o.id === p.orderId);
            const bot = getShopBot(p.shopId);
            return (
              <article key={p.id} className="flex items-start gap-3 p-4">
                <Bot color={bot.color} shape={bot.shape} size={38} mood="awake" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-black">{p.shopName}</h2>
                    <span className="text-lg font-bold text-black">₹{p.amountInr}</span>
                  </div>
                  {order && (
                    <p className="text-sm text-[#1c1c1e]">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-xs text-[#6e6e73]">
                      {p.id} · {new Date(p.createdAt).toLocaleString()}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        p.status === "success"
                          ? "bg-[#34c759]/15 text-[#248a3d]"
                          : p.status === "pending"
                            ? "bg-[#ff9500]/15 text-[#c93400]"
                            : "bg-[#ff3b30]/15 text-[#d70015]"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
