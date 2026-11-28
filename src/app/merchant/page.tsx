"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Lock, Mic, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Bot, getShopBot } from "@/components/Bot";
import { SEED_SHOPS } from "@/lib/seed";
import { speakText } from "@/lib/speech-client";
import { Order, OrderStatus, Product } from "@/lib/types";

export default function MerchantDashboardPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [shopId, setShopId] = useState(SEED_SHOPS[0].id);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState({ ordersToday: 0, revenueTodayInr: 0 });

  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newUnit, setNewUnit] = useState("1 kg");
  const [voiceCommand, setVoiceCommand] = useState("");
  const [voiceStatus, setVoiceStatus] = useState("");
  const [upiIdInput, setUpiIdInput] = useState("");
  const [upiStatus, setUpiStatus] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");

  const loadMerchantData = useCallback(async () => {
    const res = await fetch(`/api/merchant?shopId=${encodeURIComponent(shopId)}`);
    const data = await res.json();
    if (data.shop?.upiId) setUpiIdInput((prev) => prev || data.shop.upiId);
    if (data.catalog) setCatalog(data.catalog);
    if (data.orders) setOrders(data.orders);
    if (data.summary) setSummary(data.summary);
  }, [shopId]);

  useEffect(() => {
    if (!authenticated) return;
    loadMerchantData();
    const interval = setInterval(loadMerchantData, 2000);
    return () => clearInterval(interval);
  }, [authenticated, loadMerchantData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError("");
    const res = await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", pin }),
    });
    const data = await res.json();
    if (data.authenticated) {
      setAuthenticated(true);
    } else {
      setPinError("Invalid PIN. Demo PIN is 1234.");
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrice) return;
    await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_product",
        shopId,
        name: newName,
        priceInr: Number(newPrice),
        unit: newUnit,
      }),
    });
    setNewName("");
    setNewPrice("");
    await loadMerchantData();
  };

  const handleToggleStock = async (productId: string) => {
    await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_stock", shopId, productId }),
    });
    await loadMerchantData();
  };

  const handleUpdatePrice = async (product: Product, nextPrice: number) => {
    if (Number.isNaN(nextPrice) || nextPrice < 0) return;
    await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_product",
        ...product,
        priceInr: nextPrice,
      }),
    });
    await loadMerchantData();
  };

  const handleDeleteProduct = async (productId: string) => {
    await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_product", productId }),
    });
    await loadMerchantData();
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_order_status", orderId, status }),
    });
    await loadMerchantData();
  };

  const handleVoiceCatalogUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voiceCommand.trim()) return;
    const res = await fetch("/api/merchant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "voice_update", shopId, utterance: voiceCommand }),
    });
    const data = await res.json();
    setVoiceStatus(data.reply || "");
    if (data.reply) {
      await speakText(data.reply, "en-IN");
    }
    setVoiceCommand("");
    await loadMerchantData();
  };

  if (!authenticated) {
    return (
      <section className="mx-auto max-w-md rounded-[20px] bg-white p-6 space-y-5 shadow-[0_2px_12px_rgba(0,0,0,0.05)]">
        <div className="flex items-center gap-3 text-black">
          <div className="flex size-10 items-center justify-center rounded-full bg-[#e5e5ea]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold">Merchant Login</h1>
        </div>
        <p className="text-base text-[#6e6e73]">
          Enter your shop PIN to manage products, UPI ID, and live orders. (Demo PIN:{" "}
          <code className="rounded bg-[#f5f5f7] px-1.5 py-0.5 font-semibold text-black">1234</code>)
        </p>
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter 4-digit PIN"
            aria-label="Shop PIN"
            className="w-full rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-5 py-3 text-xl tracking-widest text-black"
          />
          {pinError && <p className="text-sm font-medium text-[#ff3b30]">{pinError}</p>}
          <button
            type="submit"
            className="pressable w-full rounded-full bg-black py-3.5 text-lg font-semibold text-white"
          >
            Unlock Dashboard
          </button>
        </form>
      </section>
    );
  }

  const bot = getShopBot(shopId);

  return (
    <div className="space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Bot color={bot.color} shape={bot.shape} size={40} mood="awake" />
          <h1 className="text-2xl font-bold tracking-tight text-black">Merchant</h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Select shop"
            value={shopId}
            onChange={(e) => {
              setShopId(e.target.value);
              setUpiIdInput("");
              setUpiStatus("");
            }}
            className="rounded-full bg-[#e5e5ea] px-4 py-2 text-sm font-semibold text-black"
          >
            {SEED_SHOPS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadMerchantData}
            aria-label="Refresh dashboard"
            className="pressable flex size-9 items-center justify-center rounded-full bg-[#e5e5ea] text-black"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Shop UPI ID Editor */}
      <section className="rounded-[16px] bg-white p-5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <h2 className="text-base font-semibold text-black">Shop UPI ID (for UPI Blink)</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setUpiStatus("");
            const res = await fetch("/api/merchant", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "update_upi_id", shopId, upiId: upiIdInput }),
            });
            const data = await res.json();
            if (data.shop) {
              setUpiIdInput(data.shop.upiId);
              setUpiStatus(`Saved UPI ID: ${data.shop.upiId}`);
            } else {
              setUpiStatus(data.error || "Failed to save UPI ID");
            }
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={upiIdInput}
            onChange={(e) => setUpiIdInput(e.target.value)}
            placeholder="e.g. yourshop@okaxis"
            aria-label="Shop UPI ID"
            className="flex-1 rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-2 text-base text-black"
          />
          <button
            type="submit"
            className="pressable rounded-full bg-black px-5 py-2 text-sm font-semibold text-white"
          >
            Save UPI
          </button>
        </form>
        {upiStatus && <p className="text-sm font-medium text-[#34c759]">{upiStatus}</p>}
      </section>

      {/* Daily Summary */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-[16px] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium uppercase tracking-wide text-[#6e6e73]">Orders Today</p>
          <p className="mt-1 text-3xl font-bold text-black">{summary.ordersToday}</p>
        </div>
        <div className="rounded-[16px] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium uppercase tracking-wide text-[#6e6e73]">Revenue Today</p>
          <p className="mt-1 text-3xl font-bold text-[#34c759]">₹{summary.revenueTodayInr}</p>
        </div>
      </section>

      {/* Voice Catalog Update */}
      <section className="rounded-[16px] bg-white p-5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <h2 className="flex items-center gap-2 text-base font-semibold text-black">
          <Mic className="h-4 w-4" /> Quick Price Update by Voice / Command
        </h2>
        <form onSubmit={handleVoiceCatalogUpdate} className="flex gap-2">
          <input
            type="text"
            value={voiceCommand}
            onChange={(e) => setVoiceCommand(e.target.value)}
            placeholder='e.g. "Milk ka daam 32 rupaye kar do"'
            className="flex-1 rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-2 text-base text-black"
          />
          <button
            type="submit"
            className="pressable rounded-full bg-black px-5 py-2 text-sm font-semibold text-white"
          >
            Update
          </button>
        </form>
        {voiceStatus && <p className="text-sm font-medium text-[#34c759]">{voiceStatus}</p>}
      </section>

      {/* Live Incoming Orders */}
      <section className="rounded-[16px] bg-white p-5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <h2 className="text-lg font-bold text-black">Incoming Orders (Live)</h2>
        {orders.length === 0 ? (
          <p className="text-base text-[#6e6e73]">No orders yet for this shop.</p>
        ) : (
          <div className="divide-y divide-[#c6c6c8]/50">
            {orders.map((order) => (
              <div key={order.id} className="py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-black">
                      {order.id} · ₹{order.totalInr}
                    </p>
                    <p className="text-sm text-[#6e6e73]">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f5f5f7] px-3 py-1 text-xs font-bold uppercase text-black">
                    {order.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleOrderStatus(order.id, "ready")}
                    className="pressable rounded-full bg-[#e5e5ea] px-4 py-1.5 text-sm font-semibold text-black"
                  >
                    Mark Ready
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOrderStatus(order.id, "collected")}
                    className="pressable flex items-center gap-1 rounded-full bg-black px-4 py-1.5 text-sm font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" /> Collected
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add Product */}
      <section className="rounded-[16px] bg-white p-5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <h2 className="text-lg font-bold text-black">Add Product</h2>
        <form onSubmit={handleAddProduct} className="grid gap-2.5 sm:grid-cols-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Product name"
            className="rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-2 text-base text-black sm:col-span-2"
          />
          <input
            type="number"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="Price ₹"
            className="rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-4 py-2 text-base text-black"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="Unit"
              className="w-24 rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-3 py-2 text-base text-black"
            />
            <button
              type="submit"
              aria-label="Add product"
              className="pressable flex size-10 items-center justify-center rounded-full bg-black text-white"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </form>
      </section>

      {/* Product Catalog */}
      <section className="rounded-[16px] bg-white p-5 space-y-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-black">Catalog ({catalog.length} items)</h2>
          <input
            type="search"
            value={catalogQuery}
            onChange={(e) => setCatalogQuery(e.target.value)}
            placeholder="Filter items..."
            aria-label="Filter catalog items"
            className="rounded-full border border-[#c6c6c8] bg-[#f5f5f7] px-3.5 py-1.5 text-sm text-black placeholder:text-[#6e6e73]"
          />
        </div>
        <div className="divide-y divide-[#c6c6c8]/50">
          {catalog
            .filter((p) =>
              !catalogQuery.trim()
                ? true
                : p.name.toLowerCase().includes(catalogQuery.trim().toLowerCase())
            )
            .map((product) => (
            <div
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="text-base font-semibold text-black">{product.name}</p>
                <p className="text-xs text-[#6e6e73]">{product.unit}</p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1 rounded-full bg-[#f5f5f7] px-3 py-1">
                  <span className="text-sm text-[#6e6e73]">₹</span>
                  <input
                    type="number"
                    aria-label={`Price for ${product.name}`}
                    defaultValue={product.priceInr}
                    onBlur={(e) => handleUpdatePrice(product, Number(e.target.value))}
                    className="w-16 bg-transparent text-base font-bold text-black focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleStock(product.id)}
                  className={`pressable rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    product.inStock
                      ? "bg-[#34c759] text-white"
                      : "bg-[#e5e5ea] text-[#6e6e73]"
                  }`}
                >
                  {product.inStock ? "In Stock" : "Out of Stock"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct(product.id)}
                  aria-label={`Delete ${product.name}`}
                  className="pressable flex size-8 items-center justify-center rounded-full bg-[#f5f5f7] text-[#6e6e73] hover:text-[#ff3b30]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
