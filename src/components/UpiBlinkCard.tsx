"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, QrCode, Smartphone } from "lucide-react";
import { Bot, getShopBot } from "./Bot";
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
  const bot = getShopBot(payment.shopId);

  const genericLink = payment.upiLinks?.generic || "";

  useEffect(() => {
    if (!genericLink) return;
    QRCode.toDataURL(genericLink, {
      width: 240,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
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
      className="rise rounded-[20px] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.06)] space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Bot color={bot.color} shape={bot.shape} size={44} mood="awake" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6e6e73]">
              UPI Blink · Manual Pay
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-black">{payment.shopName}</h2>
          </div>
        </div>
        <span className="text-3xl font-bold tracking-tight text-black">₹{payment.amountInr}</span>
      </div>

      {/* Shop UPI ID + Copy */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] px-4 py-3">
        <div>
          <p className="text-xs font-medium text-[#6e6e73]">Shop UPI ID</p>
          <p className="font-mono text-base font-semibold text-black">{payment.upiId}</p>
        </div>
        <button
          type="button"
          onClick={handleCopyUpi}
          className="pressable flex items-center gap-1.5 rounded-full bg-[#e5e5ea] px-4 py-2 text-sm font-semibold text-black hover:bg-[#d1d1d6]"
        >
          {copied ? <Check className="h-4 w-4 text-[#34c759]" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy UPI"}
        </button>
      </div>

      {/* Direct App Blink Buttons */}
      {payment.upiLinks && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm font-medium text-[#6e6e73]">
            <Smartphone className="h-4 w-4 text-black" /> Tap to open your UPI app directly:
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={payment.upiLinks.gpay}
              className="pressable flex items-center justify-center gap-1.5 rounded-full bg-black px-4 py-3 text-base font-semibold text-white"
            >
              Google Pay <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.phonepe}
              className="pressable flex items-center justify-center gap-1.5 rounded-full bg-[#5f259f] px-4 py-3 text-base font-semibold text-white"
            >
              PhonePe <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.paytm}
              className="pressable flex items-center justify-center gap-1.5 rounded-full bg-[#00baf2] px-4 py-3 text-base font-semibold text-white"
            >
              Paytm <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href={payment.upiLinks.generic}
              className="pressable flex items-center justify-center gap-1.5 rounded-full bg-[#e5e5ea] px-4 py-3 text-base font-semibold text-black"
            >
              Any UPI App <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {/* Scannable QR Code */}
      {qrDataUrl && (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#f5f5f7] p-4">
          <p className="flex items-center gap-1.5 text-sm font-medium text-[#6e6e73]">
            <QrCode className="h-4 w-4 text-black" /> Or scan with any UPI app
          </p>
          <img
            src={qrDataUrl}
            alt={`UPI QR code for ${payment.shopName} ₹${payment.amountInr}`}
            className="h-44 w-44 rounded-xl bg-white p-2 shadow-sm"
          />
          <a
            href={`/pay/${payment.id}`}
            className="text-xs font-medium text-[#007aff] underline"
          >
            Shareable Blink link: /pay/{payment.id}
          </a>
        </div>
      )}

      {/* Manual Confirmation */}
      <div className="space-y-3 border-t border-[#c6c6c8]/50 pt-4">
        <input
          type="text"
          value={upiRef}
          onChange={(e) => setUpiRef(e.target.value)}
          placeholder="Optional: 12-digit UPI UTR / Reference No."
          aria-label="Optional UPI UTR reference number"
          className="w-full rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-3 text-base text-black placeholder:text-[#6e6e73]"
        />
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirmPaid(upiRef)}
            className="pressable flex-1 rounded-full bg-black py-3.5 text-lg font-semibold text-white disabled:opacity-40"
          >
            I&apos;ve Paid ₹{payment.amountInr}
          </button>
          {onCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="pressable rounded-full bg-[#e5e5ea] px-5 py-3.5 text-base font-semibold text-black"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
