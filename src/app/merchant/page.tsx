"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Lock, Mic, Plus, RefreshCw, Trash2 } from "lucide-react";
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

  // Add/Edit product form
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newUnit, setNewUnit] = useState("1 kg");
  const [voiceCommand, setVoiceCommand] = useState("");
  const [voiceStatus, setVoiceStatus] = useState("");
  const [upiIdInput, setUpiIdInput] = useState("");
  const [upiStatus, setUpiStatus] = useState("");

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
      <section className="mx-auto max-w-md rounded-3xl border border-slate-800 bg-[#121826] p-6 space-y-5">
        <div className="flex items-center gap-3 text-amber-400">
          <Lock className="h-7 w-7" />
          <h1 className="text-3xl font-bold">Merchant Login</h1>
        </div>
        <p className="text-lg text-slate-300">
          Enter your shop PIN to manage products, prices, and live orders. (Demo PIN:{" "}
          <code className="text-amber-300">1234</code>)
        </p>
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter 4-digit PIN"
            aria-label="Shop PIN"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-2xl tracking-widest text-white"
          />
          {pinError && <p className="text-base text-rose-400">{pinError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-amber-500 py-3 text-xl font-bold text-slate-950 hover:bg-amber-400"
          >
            Unlock Dashboard
          </button>
        </form>
      </section>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-white">Merchant Dashboard</h1>
        <div className="flex items-center gap-2">
          <select
            aria-label="Select shop"
            value={shopId}
            onChange={(e) => {
              setShopId(e.target.value);
              setUpiIdInput("");
              setUpiStatus("");
            }}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-lg font-semibold text-white"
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
            className="rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-200 hover:border-amber-400"
          >
            <RefreshCw className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Shop UPI ID Editor */}
      <section className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-3">
        <h2 className="text-xl font-bold text-amber-400">Shop UPI ID (for UPI Blink)</h2>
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
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-lg text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-lg font-bold text-slate-950"
          >
            Save UPI
          </button>
        </form>
        {upiStatus && <p className="text-base text-emerald-300">{upiStatus}</p>}
      </section>

      {/* Daily Summary */}
      <section className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#121826] p-4">
          <p className="text-base text-slate-400">Orders Today</p>
          <p className="text-3xl font-extrabold text-white">{summary.ordersToday}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#121826] p-4">
          <p className="text-base text-slate-400">Revenue Today</p>
          <p className="text-3xl font-extrabold text-emerald-400">₹{summary.revenueTodayInr}</p>
        </div>
      </section>

      {/* Voice Catalog Update */}
      <section className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-amber-400">
          <Mic className="h-5 w-5" /> Quick Price Update by Voice / Command
        </h2>
        <form onSubmit={handleVoiceCatalogUpdate} className="flex gap-2">
          <input
            type="text"
            value={voiceCommand}
            onChange={(e) => setVoiceCommand(e.target.value)}
            placeholder='e.g. "Milk ka daam 32 rupaye kar do"'
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-lg text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-lg font-bold text-slate-950"
          >
            Update
          </button>
        </form>
        {voiceStatus && <p className="text-base text-emerald-300">{voiceStatus}</p>}
      </section>

      {/* Live Incoming Orders */}
      <section className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-4">
        <h2 className="text-2xl font-bold text-white">Incoming Orders (Live)</h2>
        {orders.length === 0 ? (
          <p className="text-lg text-slate-400">No orders yet for this shop.</p>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold text-white">
                      {order.id} · ₹{order.totalInr}
                    </p>
                    <p className="text-base text-slate-400">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-500/20 px-3 py-1 text-base font-bold uppercase text-amber-300">
                    {order.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleOrderStatus(order.id, "ready")}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-base font-semibold text-white hover:border-amber-400"
                  >
                    Mark Ready
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOrderStatus(order.id, "collected")}
                    className="flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 text-base font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <Check className="h-4 w-4" /> Collected
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add Product */}
      <section className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-4">
        <h2 className="text-2xl font-bold text-white">Add Product</h2>
        <form onSubmit={handleAddProduct} className="grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Product name"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-lg text-white sm:col-span-2"
          />
          <input
            type="number"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="Price ₹"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-lg text-white"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="Unit"
              className="w-24 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-lg text-white"
            />
            <button
              type="submit"
              aria-label="Add product"
              className="flex items-center justify-center rounded-xl bg-amber-500 px-4 py-2 text-lg font-bold text-slate-950"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </form>
      </section>

      {/* Product Catalog */}
      <section className="rounded-3xl border border-slate-800 bg-[#121826] p-5 space-y-4">
        <h2 className="text-2xl font-bold text-white">Catalog ({catalog.length} items)</h2>
        <div className="space-y-3">
          {catalog.map((product) => (
            <div
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <div>
                <p className="text-xl font-bold text-white">{product.name}</p>
                <p className="text-base text-slate-400">{product.unit}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  <span className="text-lg text-slate-400">₹</span>
                  <input
                    type="number"
                    aria-label={`Price for ${product.name}`}
                    defaultValue={product.priceInr}
                    onBlur={(e) => handleUpdatePrice(product, Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-lg font-bold text-amber-300"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleStock(product.id)}
                  className={`rounded-xl px-3 py-2 text-base font-bold ${
                    product.inStock
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  }`}
                >
                  {product.inStock ? "In Stock" : "Out of Stock"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct(product.id)}
                  aria-label={`Delete ${product.name}`}
                  className="rounded-xl border border-slate-700 p-2 text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
