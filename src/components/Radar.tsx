"use client";

import { User } from "lucide-react";
import { Bot, getShopBot } from "./Bot";
import { Shop } from "@/lib/types";

const ANGLES = [-55, 55, -125, 125, 0];

export function SpatialRadar({
  shops,
  selectedShopId,
  onSelectShop,
  radius = 96,
  size = 44,
}: {
  shops: Shop[];
  selectedShopId: string | null;
  onSelectShop: (shop: Shop) => void;
  radius?: number;
  size?: number;
}) {
  const ring = size + 14;
  const stage = radius * 2 + ring + 16;
  const selectedIndex = Math.max(
    0,
    shops.findIndex((s) => s.id === selectedShopId)
  );
  const yaw = selectedShopId ? ANGLES[selectedIndex % ANGLES.length] : 0;

  return (
    <div
      className="relative mx-auto select-none"
      style={{ width: stage, height: stage }}
      role="img"
      aria-label="Nearby shops arranged around you. Tap any shop bot to connect."
    >
      <div
        className="absolute rounded-full border border-[#c6c6c8]/70"
        style={{ inset: ring / 2 + 8 }}
      />
      <div
        className="absolute left-1/2 top-1/2 h-0 w-0"
        style={{
          transform: `rotate(${yaw}deg)`,
          transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <div
          className="absolute bg-black/10"
          style={{
            width: radius * 1.1,
            height: radius * 1.15,
            left: (-radius * 1.1) / 2,
            top: -radius * 1.15,
            clipPath: "polygon(50% 100%, 0 0, 100% 0)",
            maskImage: "linear-gradient(to top, black, transparent)",
          }}
        />
      </div>

      <div className="absolute left-1/2 top-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#6e6e73] shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
        <User size={18} fill="currentColor" strokeWidth={0} />
      </div>

      {shops.slice(0, 5).map((shop, idx) => {
        const azimuth = ANGLES[idx % ANGLES.length];
        const rad = (azimuth * Math.PI) / 180;
        const active = selectedShopId === shop.id;
        const bot = getShopBot(shop.id);

        return (
          <button
            key={shop.id}
            type="button"
            onClick={() => onSelectShop(shop)}
            aria-label={`Select ${shop.name}, ${shop.distanceMeters ?? 0} meters away`}
            className="pressable absolute left-1/2 top-1/2 flex flex-col items-center cursor-pointer focus:outline-none"
            style={{
              transform: `translate(calc(-50% + ${Math.sin(rad) * radius}px), calc(-50% + ${-Math.cos(rad) * radius}px))`,
            }}
          >
            <div
              className="relative flex items-center justify-center"
              style={{ width: ring, height: ring }}
            >
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 66 66" aria-hidden="true">
                <circle
                  cx="33"
                  cy="33"
                  r="31"
                  fill="none"
                  stroke="#000000"
                  strokeWidth="3"
                  strokeLinecap="round"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={active ? 0 : 1}
                  style={{ transition: `stroke-dashoffset ${active ? 280 : 180}ms ease-out` }}
                />
              </svg>
              <Bot
                color={bot.color}
                shape={bot.shape}
                size={size}
                mood={active ? "awake" : "idle"}
                look={-Math.sin(rad)}
              />
            </div>
            <span className="mt-0.5 max-w-[92px] truncate rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-black shadow-sm">
              {shop.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
