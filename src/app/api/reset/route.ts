import { NextResponse } from "next/server";
import { resetDemoDatabase } from "@/lib/db";

export async function POST() {
  await resetDemoDatabase();
  return NextResponse.json({ ok: true, message: "Demo seed data restored." });
}
