import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Air Saathi — Voice-First Local Commerce",
  description:
    "Speak to nearby shops in Hindi, Marathi, Tamil, Bengali, Telugu, or English and order by voice.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#f5f5f7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f5f5f7] text-black antialiased">
        <div
          role="banner"
          className="border-b border-[#c6c6c8]/60 bg-white/80 px-4 py-1.5 text-center text-xs font-medium text-[#6e6e73] backdrop-blur"
        >
          Simulated Demo · Collect from shop · UPI Blink & Simulated INR
        </div>

        <header className="sticky top-0 z-30 border-b border-[#c6c6c8]/60 bg-[#f5f5f7]/90 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
            <Link
              href="/"
              className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-black"
            >
              <span className="inline-block size-3 rounded-full bg-black" aria-hidden="true" />
              Air Saathi
            </Link>
            <nav aria-label="Primary navigation" className="flex items-center gap-2 text-sm font-semibold">
              <Link
                href="/"
                className="pressable rounded-full bg-[#e5e5ea] px-3.5 py-1.5 text-black hover:bg-[#d1d1d6]"
              >
                Explore
              </Link>
              <Link
                href="/history"
                className="pressable rounded-full bg-[#e5e5ea] px-3.5 py-1.5 text-black hover:bg-[#d1d1d6]"
              >
                Receipts
              </Link>
              <Link
                href="/merchant"
                className="pressable rounded-full bg-black px-3.5 py-1.5 text-white hover:opacity-90"
              >
                Merchant
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-2xl px-4 py-5">{children}</main>
      </body>
    </html>
  );
}
