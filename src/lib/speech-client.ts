"use client";

import { SupportedLanguage } from "./types";

export interface SpeechResult {
  transcript: string;
  confidence: number;
  languageCode: SupportedLanguage;
  provider: string;
}

export async function speakText(
  text: string,
  languageCode: SupportedLanguage = "en-IN"
): Promise<void> {
  if (!text) return;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, languageCode }),
    });
    const data = await res.json();
    if (data.audioBase64) {
      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      await audio.play();
      return;
    }
  } catch {
    // Fall back to browser speechSynthesis
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = languageCode;
    utterance.rate = 0.96;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === languageCode.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(languageCode.slice(0, 2).toLowerCase())) ||
      voices.find((v) => v.lang.includes("IN"));
    if (match) utterance.voice = match;
    await new Promise<void>((resolve) => {
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }
}

export async function transcribeBlobOrFallback(
  blob: Blob,
  languageCode: SupportedLanguage
): Promise<SpeechResult> {
  const formData = new FormData();
  formData.append("audio", blob, "speech.webm");
  formData.append("language", languageCode);

  const res = await fetch("/api/stt", {
    method: "POST",
    body: formData,
  });
  const data = await res.json();
  return {
    transcript: data.transcript || "",
    confidence: typeof data.confidence === "number" ? data.confidence : 0,
    languageCode: (data.languageCode as SupportedLanguage) || languageCode,
    provider: data.provider || "browser",
  };
}

export function startBrowserSpeechRecognition(
  languageCode: SupportedLanguage,
  onResult: (res: SpeechResult) => void,
  onError: (err: string) => void
): (() => void) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: { results: { 0: { 0: { transcript: string; confidence: number } } } }) => void;
      onerror: (e: { error: string }) => void;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: { results: { 0: { 0: { transcript: string; confidence: number } } } }) => void;
      onerror: (e: { error: string }) => void;
      start: () => void;
      stop: () => void;
    };
  };

  const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Rec) {
    onError("Speech recognition is not supported in this browser. Use Type instead.");
    return null;
  }

  const recognition = new Rec();
  recognition.lang = languageCode;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const alt = event.results[0]?.[0];
    onResult({
      transcript: alt?.transcript || "",
      confidence: typeof alt?.confidence === "number" && alt.confidence > 0 ? alt.confidence : 0.85,
      languageCode,
      provider: "browser",
    });
  };

  recognition.onerror = (event) => {
    onError(event.error || "speech-error");
  };

  recognition.start();
  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}
