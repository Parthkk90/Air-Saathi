"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Keyboard,
  MapPin,
  Mic,
  MicOff,
  Minus,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Store,
  Volume2,
  X,
} from "lucide-react";
import {
  speakText,
  startBrowserSpeechRecognition,
  transcribeBlobOrFallback,
} from "@/lib/speech-client";
import { UpiBlinkCard } from "@/components/UpiBlinkCard";
import { AgentTurnResponse, Payment, SessionState, Shop, SupportedLanguage } from "@/lib/types";

const WELCOME_LINE =
  "Welcome to Air Saathi. You can ask me to find a shop or buy something nearby. What are you looking for?";

const CONFIDENCE_THRESHOLD = 0.6;
const SILENCE_PROMPT_MS = 8000;
const SILENCE_IDLE_MS = 30000;

export default function CustomerVoicePage() {
  const [sessionId] = useState<string>(() => {
    if (typeof window === "undefined") return "demo-session";
    const saved = window.localStorage.getItem("air-saathi-session-id");
    if (saved) return saved;
    const id = `sess-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem("air-saathi-session-id", id);
    return id;
  });

  const [session, setSession] = useState<SessionState | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [spokenText, setSpokenText] = useState<string>(WELCOME_LINE);
  const [heardText, setHeardText] = useState<string>("");
  const [language, setLanguage] = useState<SupportedLanguage>("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showTypeFallback, setShowTypeFallback] = useState(false);
  const [typedInput, setTypedInput] = useState("");
  const [pendingApproval, setPendingApproval] = useState<Payment | null>(null);
  const [upiBlinkPayment, setUpiBlinkPayment] = useState<Payment | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [limitInput, setLimitInput] = useState("500");
  const [coords, setCoords] = useState<{ lat?: number; lng?: number }>({});
  const [statusNotice, setStatusNotice] = useState<string>("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const stopBrowserRecRef = useRef<(() => void) | null>(null);
  const silencePromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasWelcomedRef = useRef(false);

  const clearSilenceTimers = useCallback(() => {
    if (silencePromptTimerRef.current) clearTimeout(silencePromptTimerRef.current);
    if (silenceIdleTimerRef.current) clearTimeout(silenceIdleTimerRef.current);
  }, []);

  const loadInitialState = useCallback(async () => {
    try {
      const [sessRes, shopsRes] = await Promise.all([
        fetch(`/api/agent?sessionId=${encodeURIComponent(sessionId)}`),
        fetch(
          coords.lat && coords.lng
            ? `/api/shops?lat=${coords.lat}&lng=${coords.lng}`
            : "/api/shops"
        ),
      ]);
      const sessData = await sessRes.json();
      const shopsData = await shopsRes.json();
      if (sessData.session) {
        setSession(sessData.session);
        setLimitInput(String(sessData.session.spendLimitInr));
      }
      if (shopsData.shops) setShops(shopsData.shops);
    } catch {
      setStatusNotice("Could not connect to server.");
    }
  }, [coords.lat, coords.lng, sessionId]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setCoords({}) // Falls back to Pune demo coordinates on server
      );
    }
  }, []);

  useEffect(() => {
    loadInitialState();
  }, [loadInitialState]);

  const handleUtterance = useCallback(
    async (utterance: string, confidence = 0.95) => {
      clearSilenceTimers();
      const trimmed = utterance.trim();
      if (!trimmed) return;

      setHeardText(trimmed);

      if (confidence > 0 && confidence < CONFIDENCE_THRESHOLD) {
        const retryLine = "I couldn't hear you clearly. Could you repeat that?";
        setSpokenText(retryLine);
        await speakText(retryLine, language);
        return;
      }

      setIsProcessing(true);
      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            utterance: trimmed,
            lat: coords.lat,
            lng: coords.lng,
          }),
        });
        const data = (await res.json()) as AgentTurnResponse;
        if (data.session) setSession(data.session);
        if (data.nearbyShops) setShops(data.nearbyShops);
        if (data.language) setLanguage(data.language);

        if (data.requiresApproval && data.payment) {
          setPendingApproval(data.payment);
        } else if (data.payment?.status === "success") {
          setPendingApproval(null);
          setReceipt(data.payment);
        }

        setSpokenText(data.reply);
        await speakText(data.reply, data.language || language);
      } catch {
        const errLine = "Sorry, something went wrong. Please try again.";
        setSpokenText(errLine);
        await speakText(errLine, language);
      } finally {
        setIsProcessing(false);
      }
    },
    [clearSilenceTimers, coords.lat, coords.lng, language, sessionId]
  );

  const stopListening = useCallback(() => {
    clearSilenceTimers();
    setIsListening(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (stopBrowserRecRef.current) {
      stopBrowserRecRef.current();
      stopBrowserRecRef.current = null;
    }
  }, [clearSilenceTimers]);

  const startListening = useCallback(async () => {
    if (!hasWelcomedRef.current) {
      hasWelcomedRef.current = true;
    }
    if (isListening) {
      stopListening();
      return;
    }

    setStatusNotice("");
    setIsListening(true);

    // Silence prompts at 8s and 30s
    silencePromptTimerRef.current = setTimeout(async () => {
      const prompt = "Are you still there? You can continue whenever you're ready.";
      setSpokenText(prompt);
      await speakText(prompt, language);
    }, SILENCE_PROMPT_MS);

    silenceIdleTimerRef.current = setTimeout(() => {
      stopListening();
    }, SILENCE_IDLE_MS);

    try {
      const healthRes = await fetch("/api/health");
      const health = await healthRes.json();

      if (health?.providers?.stt === "browser") {
        const stopper = startBrowserSpeechRecognition(
          language,
          (res) => {
            setIsListening(false);
            clearSilenceTimers();
            handleUtterance(res.transcript, res.confidence);
          },
          (err) => {
            setIsListening(false);
            clearSilenceTimers();
            setStatusNotice(`Mic fallback: ${err}. You can tap "Type instead".`);
          }
        );
        stopBrowserRecRef.current = stopper;
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      });

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        if (blob.size < 200) return;

        setIsProcessing(true);
        const stt = await transcribeBlobOrFallback(blob, language);
        setIsProcessing(false);

        if (stt.provider === "browser" && !stt.transcript) {
          setStatusNotice("Speech API unavailable; using browser speech.");
          return;
        }
        await handleUtterance(stt.transcript, stt.confidence);
      };

      recorder.start();
    } catch {
      setIsListening(false);
      clearSilenceTimers();
      setStatusNotice("Microphone access denied or unavailable. Use Type instead.");
    }
  }, [clearSilenceTimers, handleUtterance, isListening, language, stopListening]);

  const handleCartDelta = async (productId: string, delta: number) => {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_cart", sessionId, productId, delta }),
    });
    const data = await res.json();
    if (data.session) setSession(data.session);
  };

  const handleApprovalDecision = async (decision: "approve" | "decline") => {
    if (!pendingApproval) return;
    setIsProcessing(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: decision,
          paymentId: pendingApproval.id,
          approvalToken: pendingApproval.approvalToken,
          sessionId,
        }),
      });
      const data = await res.json();
      if (data.session) setSession(data.session);
      setPendingApproval(null);

      if (data.payment?.status === "success") {
        setReceipt(data.payment);
        const line = `Payment successful. Your order has been confirmed. You can collect it from ${data.payment.shopName}.`;
        setSpokenText(line);
        await speakText(line, language);
      } else {
        const line = "Payment was declined. Your cart is still saved.";
        setSpokenText(line);
        await speakText(line, language);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayNow = async (mode: "simulated" | "upi_blink" = "simulated") => {
    if (!session || session.cart.length === 0) return;
    setIsProcessing(true);
    const idempotencyKey = `${sessionId}-${mode}-${session.cart.map((c) => `${c.productId}:${c.quantity}`).join(",")}-${Date.now()}`;
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "initiate", sessionId, idempotencyKey, mode }),
      });
      const data = await res.json();
      if (data.session) setSession(data.session);

      if (mode === "upi_blink" && data.payment) {
        setUpiBlinkPayment(data.payment);
        const line = `Please pay ₹${data.payment.amountInr} to ${data.payment.shopName} using Google Pay, PhonePe, or the QR code.`;
        setSpokenText(line);
        await speakText(line, language);
      } else if (data.payment?.requiresApproval && data.payment?.status === "pending") {
        setPendingApproval(data.payment);
        const line = `This order costs ₹${data.payment.amountInr}. Please approve the payment on your phone.`;
        setSpokenText(line);
        await speakText(line, language);
      } else if (data.payment?.status === "success") {
        setReceipt(data.payment);
        const line = `Payment successful. Your order has been confirmed. You can collect it from ${data.payment.shopName}.`;
        setSpokenText(line);
        await speakText(line, language);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpiBlinkResolve = async (decision: "approve" | "decline", upiRef?: string) => {
    if (!upiBlinkPayment) return;
    setIsProcessing(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: decision,
          paymentId: upiBlinkPayment.id,
          approvalToken: upiBlinkPayment.approvalToken,
          sessionId,
          upiRef,
        }),
      });
      const data = await res.json();
      if (data.session) setSession(data.session);
      setUpiBlinkPayment(null);

      if (data.payment?.status === "success") {
        setReceipt(data.payment);
        const line = `Payment confirmed. Your order has been sent to ${data.payment.shopName}.`;
        setSpokenText(line);
        await speakText(line, language);
      } else {
        const line = "UPI payment was cancelled. Your cart is still saved.";
        setSpokenText(line);
        await speakText(line, language);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveLimit = async (newLimit: number) => {
    setLimitInput(String(newLimit));
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_spend_limit", sessionId, spendLimitInr: newLimit }),
    });
    const data = await res.json();
    if (data.session) setSession(data.session);
  };

  const handleResetDemo = async () => {
    await fetch("/api/reset", { method: "POST" });
    await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_session", sessionId }),
    });
    setPendingApproval(null);
    setReceipt(null);
    setHeardText("");
    setSpokenText(WELCOME_LINE);
    await loadInitialState();
    setShowSettings(false);
  };

  const cartTotal = (session?.cart || []).reduce(
    (sum, item) => sum + item.priceInr * item.quantity,
    0
  );
  const selectedShop = shops.find((s) => s.id === session?.selectedShopId);

  return (
    <div className="space-y-6 pb-16">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-base text-slate-300">
          <MapPin className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <span>{selectedShop ? selectedShop.name : "Pune (Demo Location)"}</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Preferred language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-medium text-slate-100"
          >
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">Hindi / Hinglish</option>
            <option value="mr-IN">Marathi</option>
            <option value="ta-IN">Tamil</option>
            <option value="bn-IN">Bengali</option>
            <option value="te-IN">Telugu</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Open settings and spending limit"
            className="rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-200 hover:border-amber-400"
          >
            <Settings className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* Spoken Reply Card (always visible & screen-reader live) */}
      <section
        aria-live="polite"
        aria-label="Air Saathi response"
        className="rounded-3xl border border-slate-800 bg-[#121826] p-6 shadow-lg"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold uppercase tracking-wider text-amber-400">
            Air Saathi says
          </span>
          <button
            type="button"
            onClick={() => speakText(spokenText, language)}
            aria-label="Replay spoken message"
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1 text-sm text-slate-200 hover:border-amber-400"
          >
            <Volume2 className="h-4 w-4" /> Replay
          </button>
        </div>
        <p className="text-[24px] font-semibold leading-snug text-white">{spokenText}</p>
        {heardText && (
          <p className="mt-3 border-t border-slate-800 pt-3 text-base text-slate-400">
            I heard: <span className="text-slate-200">&ldquo;{heardText}&rdquo;</span>
          </p>
        )}
        {statusNotice && (
          <p className="mt-2 text-base font-medium text-amber-300">{statusNotice}</p>
        )}
      </section>

      {/* Over-limit Phone Approval Screen */}
      {pendingApproval && (
        <section
          aria-label="Phone payment approval required"
          className="rounded-3xl border-2 border-amber-400 bg-amber-950/30 p-6 space-y-5"
        >
          <div className="flex items-center gap-3 text-amber-300">
            <ShieldAlert className="h-9 w-9 shrink-0" />
            <h2 className="text-[32px] font-bold leading-tight">Approve Payment</h2>
          </div>
          <p className="text-[22px] text-slate-100">
            Order at <strong>{pendingApproval.shopName}</strong> costs{" "}
            <strong className="text-amber-300">₹{pendingApproval.amountInr}</strong>, which is
            above your ₹{session?.spendLimitInr ?? 500} limit.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleApprovalDecision("approve")}
              disabled={isProcessing}
              className="rounded-2xl bg-emerald-500 px-6 py-5 text-2xl font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => handleApprovalDecision("decline")}
              disabled={isProcessing}
              className="rounded-2xl bg-rose-600 px-6 py-5 text-2xl font-bold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </section>
      )}

      {/* UPI Blink Card */}
      {upiBlinkPayment && (
        <UpiBlinkCard
          payment={upiBlinkPayment}
          busy={isProcessing}
          onConfirmPaid={(upiRef) => handleUpiBlinkResolve("approve", upiRef)}
          onCancel={() => handleUpiBlinkResolve("decline")}
        />
      )}

      {/* Payment Receipt Card */}
      {receipt && receipt.status === "success" && (
        <section
          aria-label="Order receipt"
          className="rounded-3xl border-2 border-emerald-500/60 bg-emerald-950/25 p-6 space-y-3"
        >
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
            <h2 className="text-[32px] font-bold">Order Confirmed</h2>
          </div>
          <p className="text-xl text-slate-100">
            Shop: <strong>{receipt.shopName}</strong> — Collect from shop
          </p>
          <p className="text-xl text-slate-200">
            Paid: <strong className="text-emerald-300">₹{receipt.amountInr}</strong> (Simulated)
          </p>
          <p className="text-base text-slate-400">
            Transaction ID: {receipt.id} · Order: {receipt.orderId}
          </p>
        </section>
      )}

      {/* Primary Action: Pulsing Microphone (~25% of viewport) */}
      {!pendingApproval && (
        <section className="flex flex-col items-center justify-center py-4">
          <button
            type="button"
            onClick={startListening}
            disabled={isProcessing}
            aria-label={isListening ? "Stop listening" : "Tap to speak to Air Saathi"}
            className={`flex h-48 w-48 flex-col items-center justify-center rounded-full border-4 transition focus:outline-none focus:ring-4 focus:ring-amber-300 ${
              isListening
                ? "mic-pulsing border-amber-300 bg-amber-400 text-slate-950"
                : "border-amber-500/70 bg-amber-500 text-slate-950 hover:bg-amber-400"
            } disabled:opacity-60`}
          >
            {isListening ? <MicOff className="h-16 w-16" /> : <Mic className="h-16 w-16" />}
            <span className="mt-2 text-xl font-bold">
              {isProcessing ? "Thinking..." : isListening ? "Listening..." : "Tap & Speak"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowTypeFallback((v) => !v)}
            className="mt-4 flex items-center gap-1.5 text-base text-slate-400 underline hover:text-amber-300"
          >
            <Keyboard className="h-4 w-4" />
            {showTypeFallback ? "Hide keyboard" : "Type instead"}
          </button>

          {showTypeFallback && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!typedInput.trim()) return;
                handleUtterance(typedInput, 1.0);
                setTypedInput("");
              }}
              className="mt-3 flex w-full gap-2"
            >
              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder='e.g. "Mujhe two milk packets aur one bread chahiye"'
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-lg text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-500 px-5 py-3 text-lg font-bold text-slate-950 hover:bg-amber-400"
              >
                Send
              </button>
            </form>
          )}
        </section>
      )}

      {/* Editable Order Summary */}
      {session && session.cart.length > 0 && (
        <section
          aria-label="Your order summary"
          className="rounded-3xl border border-slate-800 bg-[#121826] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[32px] font-bold text-white">Your Order</h2>
            <span className="text-[32px] font-extrabold text-amber-400">₹{cartTotal}</span>
          </div>

          <ul className="space-y-3">
            {session.cart.map((item) => (
              <li
                key={item.productId}
                className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3"
              >
                <div>
                  <p className="text-2xl font-bold text-white">{item.name}</p>
                  <p className="text-base text-slate-400">
                    ₹{item.priceInr} / {item.unit}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={`Decrease ${item.name} quantity`}
                    onClick={() => handleCartDelta(item.productId, -1)}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-white hover:border-amber-400"
                  >
                    <Minus className="h-6 w-6" />
                  </button>
                  <span className="w-8 text-center text-2xl font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${item.name} quantity`}
                    onClick={() => handleCartDelta(item.productId, 1)}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-white hover:border-amber-400"
                  >
                    <Plus className="h-6 w-6" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handlePayNow("upi_blink")}
              disabled={isProcessing}
              className="w-full rounded-2xl bg-amber-500 py-4 text-xl font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              Pay via UPI Blink (GPay / PhonePe)
            </button>
            <button
              type="button"
              onClick={() => handlePayNow("simulated")}
              disabled={isProcessing}
              className="w-full rounded-2xl bg-emerald-500 py-4 text-xl font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Simulated Pay ₹{cartTotal}
            </button>
          </div>
        </section>
      )}

      {/* Nearby Kirana Shops */}
      <section aria-label="Nearby kirana shops" className="space-y-3">
        <h2 className="text-2xl font-bold text-slate-200">Nearby Kirana Shops</h2>
        <div className="grid gap-3">
          {shops.map((shop, index) => {
            const isSelected = session?.selectedShopId === shop.id;
            return (
              <button
                key={shop.id}
                type="button"
                onClick={() => handleUtterance(shop.name, 1.0)}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  isSelected
                    ? "border-amber-400 bg-amber-500/15"
                    : "border-slate-800 bg-[#121826] hover:border-slate-600"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Store className="h-7 w-7 text-amber-400 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-2xl font-bold text-white">
                      {index + 1}. {shop.name}
                    </p>
                    <p className="text-base text-slate-400">{shop.address}</p>
                  </div>
                </div>
                <span className="rounded-xl bg-slate-800 px-3 py-1.5 text-base font-semibold text-amber-300">
                  {shop.distanceMeters ?? 0}m
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Settings Modal */}
      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-[#121826] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-white">Demo Settings</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="spend-limit" className="block text-lg font-semibold text-slate-200">
                Spending Limit (₹)
              </label>
              <div className="flex gap-2">
                <input
                  id="spend-limit"
                  type="number"
                  value={limitInput}
                  onChange={(e) => setLimitInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xl text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSaveLimit(Number(limitInput || 500))}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-lg font-bold text-slate-950"
                >
                  Save
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSaveLimit(80)}
                  className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-base font-semibold text-amber-300"
                >
                  Demo Over-Limit (₹80)
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveLimit(500)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-base font-semibold text-slate-200"
                >
                  Default (₹500)
                </button>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={handleResetDemo}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 py-3 text-lg font-bold text-rose-300 hover:bg-rose-500/25"
              >
                <RefreshCw className="h-5 w-5" /> Reset Demo Seed Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
