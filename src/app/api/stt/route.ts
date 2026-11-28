import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audio = formData.get("audio");
    const languageCode = String(formData.get("language") || "unknown");

    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: "Missing audio file" }, { status: 400 });
    }

    const providerPref = process.env.STT_PROVIDER || "sarvam";
    const sarvamKey = process.env.SARVAM_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;
    const whisperUrl = process.env.WHISPER_SERVICE_URL;

    // 1. Primary: Sarvam Saaras v4 (codemix)
    if (providerPref === "sarvam" && sarvamKey) {
      try {
        const sarvamForm = new FormData();
        sarvamForm.append("file", audio, "speech.webm");
        sarvamForm.append("model", "saaras:v4");
        sarvamForm.append("mode", "codemix");
        if (languageCode !== "unknown") {
          sarvamForm.append("language_code", languageCode);
        }

        const res = await fetch("https://api.sarvam.ai/speech-to-text", {
          method: "POST",
          headers: {
            "api-subscription-key": sarvamKey,
          },
          body: sarvamForm,
        });

        if (res.ok) {
          const data = await res.json();
          return NextResponse.json({
            transcript: data.transcript ?? "",
            confidence: typeof data.confidence === "number" ? data.confidence : 0.9,
            languageCode: data.language_code ?? languageCode,
            provider: "sarvam",
          });
        }
      } catch {
        // Fall through to next provider
      }
    }

    // 2. Fallback: OpenAI gpt-transcribe (NOT whisper-1)
    if ((providerPref === "openai" || sarvamKey || openaiKey) && openaiKey) {
      try {
        const oaForm = new FormData();
        oaForm.append("file", audio, "speech.webm");
        oaForm.append("model", "gpt-transcribe");

        const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openaiKey}`,
          },
          body: oaForm,
        });

        if (res.ok) {
          const data = await res.json();
          return NextResponse.json({
            transcript: data.text ?? "",
            confidence: 0.85,
            languageCode,
            provider: "openai",
          });
        }
      } catch {
        // Fall through to self-hosted Whisper
      }
    }

    // 3. Fallback: Self-hosted faster-whisper
    if (whisperUrl) {
      try {
        const wForm = new FormData();
        wForm.append("file", audio, "speech.webm");
        const res = await fetch(`${whisperUrl.replace(/\/$/, "")}/transcribe`, {
          method: "POST",
          body: wForm,
        });
        if (res.ok) {
          const data = await res.json();
          return NextResponse.json({
            transcript: data.text ?? data.transcript ?? "",
            confidence: typeof data.confidence === "number" ? data.confidence : 0.8,
            languageCode: data.language ?? languageCode,
            provider: "whisper",
          });
        }
      } catch {
        // Fall through to browser speech
      }
    }

    // 4. Browser Web Speech API fallback signal
    return NextResponse.json({
      transcript: "",
      confidence: 0,
      languageCode,
      provider: "browser",
      fallback: "browser",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "STT error", fallback: "browser" },
      { status: 500 }
    );
  }
}
