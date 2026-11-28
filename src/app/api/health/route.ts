import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "air-saathi",
    providers: {
      stt: process.env.SARVAM_API_KEY
        ? "sarvam"
        : process.env.OPENAI_API_KEY
          ? "openai"
          : process.env.WHISPER_SERVICE_URL
            ? "whisper"
            : "browser",
      tts: process.env.SARVAM_API_KEY ? "sarvam" : "browser",
      agent: process.env.ANTHROPIC_API_KEY ? "claude" : "rule-fallback",
      database:
        process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
          ? "supabase"
          : "local-json",
      payments: process.env.PAYMENT_MODE || "simulated",
    },
    timestamp: new Date().toISOString(),
  });
}
