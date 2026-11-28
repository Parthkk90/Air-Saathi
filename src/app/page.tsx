"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  CheckCircle2,
  Keyboard,
  List,
  MapPin,
  Mic,
  MicOff,
  Minus,
  Navigation,
  Plus,
  Radar as RadarIcon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Volume2,
  X,
} from "lucide-react";
import { Bot, getShopBot } from "@/components/Bot";
import { SpatialRadar } from "@/components/Radar";
import { UpiBlinkCard } from "@/components/UpiBlinkCard";
import {
  speakText,
  startBrowserSpeechRecognition,
  transcribeBlobOrFallback,
} from "@/lib/speech-client";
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
  const [viewMode, setViewMode] = useState<"radar" | "list">("radar");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const stopBrowserRecRef = useRef<(() => void) | null>(null);
  const silencePromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        () => setCoords({})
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
    if (isListening) {
      stopListening();
      return;
    }

    setStatusNotice("");
    setIsListening(true);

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
            setStatusNotice(`Mic fallback: ${err}. Use "Type instead" below.`);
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
      setStatusNotice("Microphone unavailable. Use Type instead.");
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
    setUpiBlinkPayment(null);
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
  const selectedShop = shops.find((s) => s.id === session?.selectedShopId) ?? null;
  const activeBot = getShopBot(selectedShop?.id);

  return (
    <div className="space-y-5 pb-16">
      {/* Top Bar: Location, Segmented Radar/List, Language, Settings */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-medium text-[#6e6e73]">
          <MapPin className="h-4 w-4 text-black" aria-hidden="true" />
          <span className="text-black font-semibold">
            {selectedShop ? selectedShop.name : "Pune (Demo)"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-[10px] bg-[#e5e5ea] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("radar")}
              aria-label="Spatial radar view"
              className={`flex h-7 w-9 items-center justify-center rounded-lg transition ${
                viewMode === "radar" ? "bg-white text-black shadow-sm" : "text-[#6e6e73]"
              }`}
            >
              <RadarIcon size={15} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              className={`flex h-7 w-9 items-center justify-center rounded-lg transition ${
                viewMode === "list" ? "bg-white text-black shadow-sm" : "text-[#6e6e73]"
              }`}
            >
              <List size={15} />
            </button>
          </div>

          <select
            aria-label="Preferred language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="rounded-full bg-[#e5e5ea] px-3 py-1.5 text-sm font-semibold text-black"
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">Hindi</option>
            <option value="mr-IN">Marathi</option>
            <option value="ta-IN">Tamil</option>
            <option value="bn-IN">Bengali</option>
            <option value="te-IN">Telugu</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Open settings"
            className="pressable flex size-9 items-center justify-center rounded-full bg-[#e5e5ea] text-black"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Spatial Radar (Round 1 "With me" Aesthetic) */}
      {viewMode === "radar" && shops.length > 0 && (
        <section className="rounded-[20px] bg-white px-4 py-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <SpatialRadar
            shops={shops}
            selectedShopId={session?.selectedShopId ?? null}
            onSelectShop={(shop) => handleUtterance(shop.name, 1.0)}
          />
          <p className="mt-1 text-center text-sm text-[#6e6e73]">
            {selectedShop
              ? `Connected to ${selectedShop.name} · ${selectedShop.distanceMeters ?? 0}m away`
              : "Tap a nearby agent or speak to connect"}
          </p>
        </section>
      )}

      {/* Conversation Card (Round 1 Bot + iMessage Bubbles) */}
      <section
        aria-live="polite"
        aria-label="Air Saathi conversation"
        className="rounded-[20px] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] space-y-4"
      >
        <div className="flex flex-col items-center gap-1.5">
          <Bot
            color={activeBot.color}
            shape={activeBot.shape}
            size={60}
            mood={isProcessing ? "speaking" : isListening ? "awake" : "idle"}
          />
          <span className="flex items-center gap-1 text-xs font-medium text-[#6e6e73]">
            <AudioLines size={13} />
            {isProcessing
              ? "Thinking..."
              : isListening
                ? "Listening..."
                : selectedShop
                  ? selectedShop.name
                  : "Air Saathi"}
          </span>
        </div>

        <div className="space-y-2.5">
          {heardText && (
            <p className="ml-auto max-w-[85%] rounded-[18px] bg-black px-4 py-2.5 text-[18px] leading-snug text-white">
              {heardText}
            </p>
          )}
          <div className="mr-auto max-w-[92%] rounded-[18px] bg-[#e5e5ea] px-4 py-3 text-[20px] font-medium leading-snug text-black">
            {spokenText}
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => speakText(spokenText, language)}
            className="pressable flex items-center gap-1.5 rounded-full bg-[#f5f5f7] px-3.5 py-1.5 text-sm font-semibold text-black"
          >
            <Volume2 className="h-4 w-4" /> Replay
          </button>
          {statusNotice && <p className="text-xs font-medium text-[#ff3b30]">{statusNotice}</p>}
        </div>
      </section>

      {/* Over-limit Phone Approval Screen */}
      {pendingApproval && (
        <section
          aria-label="Phone payment approval required"
          className="rise rounded-[20px] border-2 border-black bg-white p-5 space-y-4 shadow-[0_4px_20px_rgba(0,0,0,0.08)]"
        >
          <div className="flex items-center gap-2.5 text-black">
            <ShieldAlert className="h-7 w-7 shrink-0" />
            <h2 className="text-2xl font-bold">Approve Payment</h2>
          </div>
          <p className="text-xl text-[#1c1c1e]">
            Order at <strong>{pendingApproval.shopName}</strong> costs{" "}
            <strong>₹{pendingApproval.amountInr}</strong>, above your ₹
            {session?.spendLimitInr ?? 500} limit.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleApprovalDecision("approve")}
              disabled={isProcessing}
              className="pressable rounded-full bg-black py-3.5 text-lg font-semibold text-white disabled:opacity-40"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => handleApprovalDecision("decline")}
              disabled={isProcessing}
              className="pressable rounded-full bg-[#e5e5ea] py-3.5 text-lg font-semibold text-black disabled:opacity-40"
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
          className="rise rounded-[20px] bg-white p-5 space-y-2 shadow-[0_2px_12px_rgba(0,0,0,0.04)]"
        >
          <div className="flex items-center gap-2 text-[#34c759]">
            <CheckCircle2 className="h-7 w-7" />
            <h2 className="text-2xl font-bold text-black">Order Confirmed</h2>
          </div>
          <p className="text-lg text-black">
            <strong>{receipt.shopName}</strong> — Collect from shop
          </p>
          <p className="text-lg text-black">
            Paid: <strong>₹{receipt.amountInr}</strong>
            {receipt.upiRef ? ` · UTR: ${receipt.upiRef}` : " (Simulated)"}
          </p>
          <p className="text-sm text-[#6e6e73]">
            TXN: {receipt.id} · Order: {receipt.orderId}
          </p>
        </section>
      )}

      {/* Primary Action: Black Capsule Mic Button */}
      {!pendingApproval && !upiBlinkPayment && (
        <section className="flex flex-col items-center gap-3 py-1">
          <div className="relative flex items-center justify-center">
            {isListening && (
              <span className="loop-pulse absolute size-28 rounded-full border-2 border-black/30" />
            )}
            <button
              type="button"
              onClick={startListening}
              disabled={isProcessing}
              aria-label={isListening ? "Stop listening" : "Tap to speak to Air Saathi"}
              className={`pressable relative flex items-center gap-3 rounded-full px-8 py-5 text-xl font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.14)] ${
                isListening ? "bg-[#ff3b30] text-white" : "bg-black text-white"
              } disabled:opacity-50`}
            >
              {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              {isProcessing ? "Thinking..." : isListening ? "Listening..." : "Tap & Speak"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTypeFallback((v) => !v)}
            className="flex items-center gap-1.5 text-sm font-medium text-[#6e6e73] hover:text-black"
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
              className="flex w-full gap-2"
            >
              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder='e.g. "Mujhe two milk packets aur one bread chahiye"'
                className="flex-1 rounded-full border border-[#c6c6c8] bg-white px-4 py-2.5 text-base text-black placeholder:text-[#6e6e73]"
              />
              <button
                type="submit"
                className="pressable rounded-full bg-black px-5 py-2.5 text-base font-semibold text-white"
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
          className="rounded-[20px] bg-white p-5 space-y-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-black">Your Order</h2>
            <span className="text-3xl font-bold tracking-tight text-black">₹{cartTotal}</span>
          </div>

          <ul className="divide-y divide-[#c6c6c8]/50">
            {session.cart.map((item) => (
              <li key={item.productId} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-lg font-semibold text-black">{item.name}</p>
                  <p className="text-sm text-[#6e6e73]">
                    ₹{item.priceInr} / {item.unit}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label={`Decrease ${item.name} quantity`}
                    onClick={() => handleCartDelta(item.productId, -1)}
                    className="pressable flex size-9 items-center justify-center rounded-full bg-[#e5e5ea] text-black"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center text-lg font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${item.name} quantity`}
                    onClick={() => handleCartDelta(item.productId, 1)}
                    className="pressable flex size-9 items-center justify-center rounded-full bg-[#e5e5ea] text-black"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handlePayNow("upi_blink")}
              disabled={isProcessing}
              className="pressable w-full rounded-full bg-black py-3.5 text-base font-semibold text-white disabled:opacity-40"
            >
              Pay via UPI Blink (GPay / PhonePe)
            </button>
            <button
              type="button"
              onClick={() => handlePayNow("simulated")}
              disabled={isProcessing}
              className="pressable w-full rounded-full bg-[#e5e5ea] py-3.5 text-base font-semibold text-black disabled:opacity-40"
            >
              Simulated Pay ₹{cartTotal}
            </button>
          </div>
        </section>
      )}

      {/* Nearby Shops Grouped List (Round 1 Row Style) */}
      <section aria-label="Nearby shops" className="space-y-2">
        <p className="px-1 text-base font-semibold text-black">Nearby</p>
        <div className="divide-y divide-[#c6c6c8]/50 rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          {shops.map((shop) => {
            const isSelected = session?.selectedShopId === shop.id;
            const bot = getShopBot(shop.id);
            return (
              <button
                key={shop.id}
                type="button"
                onClick={() => handleUtterance(shop.name, 1.0)}
                className={`pressable flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                  isSelected ? "bg-[#f5f5f7]" : ""
                }`}
              >
                <Bot
                  color={bot.color}
                  shape={bot.shape}
                  size={38}
                  mood={isSelected ? "awake" : "idle"}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold text-black">{shop.name}</p>
                  <p className="truncate text-sm text-[#6e6e73]">{shop.address}</p>
                </div>
                <span className="flex items-center gap-1 text-sm font-medium text-[#6e6e73]">
                  {shop.distanceMeters ?? 0} m
                  <Navigation size={12} fill="currentColor" className="rotate-12 text-black" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-[20px] bg-white p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-black">Demo Settings</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className="pressable flex size-8 items-center justify-center rounded-full bg-[#e5e5ea] text-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="spend-limit" className="block text-sm font-semibold text-[#6e6e73]">
                Spending Limit (₹)
              </label>
              <div className="flex gap-2">
                <input
                  id="spend-limit"
                  type="number"
                  value={limitInput}
                  onChange={(e) => setLimitInput(e.target.value)}
                  className="flex-1 rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-2 text-lg text-black"
                />
                <button
                  type="button"
                  onClick={() => handleSaveLimit(Number(limitInput || 500))}
                  className="pressable rounded-full bg-black px-5 py-2 text-base font-semibold text-white"
                >
                  Save
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSaveLimit(80)}
                  className="pressable rounded-full bg-[#e5e5ea] px-3.5 py-1.5 text-sm font-semibold text-black"
                >
                  Demo Over-Limit (₹80)
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveLimit(500)}
                  className="pressable rounded-full bg-[#e5e5ea] px-3.5 py-1.5 text-sm font-semibold text-black"
                >
                  Default (₹500)
                </button>
              </div>
            </div>

            <div className="border-t border-[#c6c6c8]/50 pt-4">
              <button
                type="button"
                onClick={handleResetDemo}
                className="pressable flex w-full items-center justify-center gap-2 rounded-full bg-[#ff3b30]/10 py-3 text-base font-semibold text-[#ff3b30]"
              >
                <RefreshCw className="h-4 w-4" /> Reset Demo Seed Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
