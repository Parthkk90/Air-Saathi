import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Air Saathi — Voice Kirana Shopping",
  description:
    "Speak to a nearby kirana shop in Hindi, Marathi, Tamil, Bengali, Telugu, or English and order by voice.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#f59e0b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#090d16] text-slate-50 antialiased">
        <div
          role="banner"
          className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-base font-medium text-amber-200"
        >
          Simulated Demo — No real money, no real merchants. Collect from shop model.
        </div>

        <header className="mx-auto flex max-w-3xl items-center justify-between border-b border-slate-800 px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-2 text-2xl font-bold tracking-tight text-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <span aria-hidden="true">🎙️</span> Air Saathi
          </Link>
          <nav aria-label="Primary navigation" className="flex items-center gap-3 text-base font-semibold">
            <Link
              href="/history"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 hover:border-amber-400"
            >
              Receipts
            </Link>
            <Link
              href="/merchant"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 hover:border-amber-400"
            >
              Merchant
            </Link>
          </nav>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-5">{children}</main>
      </body>
    </html>
  );
}
