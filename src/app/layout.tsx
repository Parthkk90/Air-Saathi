import type { Metadata, Viewport } from "next";
import { NavBar } from "@/components/NavBar";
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
      <body className="min-h-screen bg-[#f5f5f7] text-black antialiased selection:bg-black selection:text-white">
        <div
          role="banner"
          className="border-b border-black/[0.05] bg-white/70 px-4 py-1 text-center text-[11px] font-medium tracking-wide text-[#6e6e73] backdrop-blur"
        >
          Simulated Demo · Collect from shop · UPI Blink &amp; Simulated INR
        </div>

        <NavBar />

        <main className="mx-auto max-w-xl px-4 pb-28 pt-4">{children}</main>
      </body>
    </html>
  );
}
