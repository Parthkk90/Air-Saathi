"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Receipt, Store } from "lucide-react";

const TABS = [
  { href: "/", label: "Explore", icon: Compass },
  { href: "/history", label: "Receipts", icon: Receipt },
  { href: "/merchant", label: "Merchant", icon: Store },
];

export function NavBar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-[#f5f5f7]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[20px] font-bold tracking-tight text-black"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-black text-white text-xs font-bold">
            A
          </span>
          Air Saathi
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 rounded-full bg-[#e5e5ea]/80 p-1"
        >
          {TABS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`pressable flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
                  active
                    ? "bg-white text-black shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                    : "text-[#6e6e73] hover:text-black"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
