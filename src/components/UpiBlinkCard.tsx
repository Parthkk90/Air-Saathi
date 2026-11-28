"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, QrCode, Smartphone } from "lucide-react";
import { Payment } from "@/lib/types";

interface UpiBlinkCardProps {
  payment: Payment;
  onConfirmPaid: (upiRef?: string) => Promise<void>;
  onCancel?: () => Promise<void>;
  busy?: boolean;
}

export function UpiBlinkCard({
  payment,
  onConfirmPaid,
  onCancel,
  busy = false,
}: UpiBlinkCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [upiRef, setUpiRef] = useState("");

  const genericLink = payment.upiLinks?.generic || "";

  useEffect(() => {
    if (!genericLink) return;
    QRCode.toDataURL(genericLink, {
      width: 240,
      margin: 2,
      color: { dark: "#090d16", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [genericLink]);

  const handleCopyUpi = async () => {
    await navigator.clipboard.writeText(payment.upiId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section
      aria-label="UPI Blink Payment"
      className="rounded-3xl border-2 border-amber-400 bg-[#121826] p-6 space-y-5 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-amber-400">
            UPI Blink · Manual Pay
          </p>
          <h2 className="text-[30px] font-bold text-white">{payment.shopName}</h2>
        </div>
        <span className="text-[32px] font-extrabold text-emerald-400">₹{payment.amountInr}</span>
      </div>

      {/* Shop UPI ID + Copy */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3">
        <div>
          <p className="text-sm text-slate-400">Shop UPI ID</p>
          <p className="text-xl font-bold text-amber-300">{payment.upiId}</p>
        </div>
        <button
          type="button"
          onClick={handleCopyUpi}
          className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-base font-semibold text-white hover:border-amber-400"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy UPI"}
        </button>
      </div>

      {/* Direct App Blink Buttons */}
      {payment.upiLinks && (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-base font-semibold text-slate-300">
            <Smartphone className="h-5 w-5 text-amber-400" /> Tap to open your UPI app directly:
          </p>
          <div className="grid grid-cols-2 gap-3">
            <a
              href={payment.upiLinks.gpay}
              className="flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-4 text-lg font-bold text-white hover:bg-blue-500"
            >
              Google Pay <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.phonepe}
              className="flex items-center justify-center gap-2 rounded-2xl bg-purple-600 px-4 py-4 text-lg font-bold text-white hover:bg-purple-500"
            >
              PhonePe <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.paytm}
              className="flex items-center justify-center gap-2 rounded-2xl bg-sky-600 px-4 py-4 text-lg font-bold text-white hover:bg-sky-500"
            >
              Paytm <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.generic}
              className="flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-4 text-lg font-bold text-slate-950 hover:bg-amber-400"
            >
              Any UPI App <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {/* Scannable QR Code for Desktop / Second Phone */}
      {qrDataUrl && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="flex items-center gap-1.5 text-base font-semibold text-slate-300">
            <QrCode className="h-5 w-5 text-amber-400" /> Or scan with any UPI app
          </p>
          <img
            src={qrDataUrl}
            alt={`UPI QR code for ${payment.shopName} ₹${payment.amountInr}`}
            className="h-48 w-48 rounded-xl bg-white p-2"
          />
          <a
            href={`/pay/${payment.id}`}
            className="text-sm text-amber-300 underline hover:text-amber-200"
          >
            Shareable Blink link: /pay/{payment.id}
          </a>
        </div>
      )}

      {/* Manual Confirmation */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <input
          type="text"
          value={upiRef}
          onChange={(e) => setUpiRef(e.target.value)}
          placeholder="Optional: 12-digit UPI UTR / Reference No."
          aria-label="Optional UPI UTR reference number"
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-lg text-white placeholder:text-slate-500"
        />
        <div className="flex gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirmPaid(upiRef)}
            className="flex-1 rounded-2xl bg-emerald-500 py-4 text-xl font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            I&apos;ve Paid ₹{payment.amountInr}
          </button>
          {onCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-2xl border border-slate-700 bg-slate-800 px-5 py-4 text-lg font-bold text-slate-200 hover:border-rose-400"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
