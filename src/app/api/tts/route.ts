import { NextRequest, NextResponse } from "next/server";

const SPEAKER_MAP: Record<string, string> = {
  "en-IN": "anushka",
  "hi-IN": "anushka",
  "mr-IN": "anushka",
  "ta-IN": "vidya",
  "bn-IN": "anushka",
  "te-IN": "vidya",
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body.text || "").trim();
    const languageCode = String(body.languageCode || "en-IN");

    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }

    const sarvamKey = process.env.SARVAM_API_KEY;
    const ttsProvider = process.env.TTS_PROVIDER || "sarvam";

    if (ttsProvider === "sarvam" && sarvamKey) {
      try {
        const res = await fetch("https://api.sarvam.ai/text-to-speech", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-subscription-key": sarvamKey,
          },
          body: JSON.stringify({
            text,
            target_language_code: languageCode,
            speaker: SPEAKER_MAP[languageCode] || "anushka",
            model: "bulbul:v3",
            pace: 1.0,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const audioBase64 = Array.isArray(data.audios) ? data.audios[0] : data.audio;
          if (audioBase64) {
            return NextResponse.json({
              audioBase64,
              mimeType: "audio/wav",
              provider: "sarvam",
            });
          }
        }
      } catch {
        // Fall through to browser speechSynthesis
      }
    }

    return NextResponse.json({
      fallback: "browser",
      provider: "browser",
      text,
      languageCode,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS error", fallback: "browser" },
      { status: 500 }
    );
  }
}
