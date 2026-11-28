import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  deleteProduct,
  getCatalog,
  getShopById,
  listOrders,
  updateOrderStatus,
  updateShopUpiId,
  upsertProduct,
} from "@/lib/db";
import { matchProductsFromUtterance } from "@/lib/nlp";
import { OrderStatus, Product } from "@/lib/types";

// Default SHA-256 of "1234" if MERCHANT_DEMO_PIN_HASH is not set
const DEFAULT_PIN_HASH = "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";

function verifyPin(pin: string): boolean {
  const expected = process.env.MERCHANT_DEMO_PIN_HASH || DEFAULT_PIN_HASH;
  const actual = crypto.createHash("sha256").update(pin.trim()).digest("hex");
  return actual === expected;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const shopId = searchParams.get("shopId") || "sai-kirana";

  const [shop, catalog, orders] = await Promise.all([
    getShopById(shopId),
    getCatalog(shopId),
    listOrders(shopId),
  ]);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todaysOrders = orders.filter((o) => o.createdAt.startsWith(todayPrefix));
  const revenueToday = todaysOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + o.totalInr, 0);

  return NextResponse.json({
    shopId,
    shop,
    catalog,
    orders,
    summary: {
      ordersToday: todaysOrders.length,
      revenueTodayInr: revenueToday,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "login") {
      const pin = String(body.pin || "");
      if (verifyPin(pin)) {
        return NextResponse.json({ authenticated: true });
      }
      return NextResponse.json({ authenticated: false, error: "Invalid PIN" }, { status: 401 });
    }

    if (action === "update_upi_id") {
      const shopId = String(body.shopId || "");
      const upiId = String(body.upiId || "").trim();
      if (!shopId || !upiId.includes("@")) {
        return NextResponse.json({ error: "Enter a valid UPI ID (e.g. name@okaxis)" }, { status: 400 });
      }
      const shop = await updateShopUpiId(shopId, upiId);
      if (!shop) {
        return NextResponse.json({ error: "Shop not found" }, { status: 404 });
      }
      return NextResponse.json({ shop });
    }

    if (action === "upsert_product") {
      const shopId = String(body.shopId || "sai-kirana");
      const name = String(body.name || "").trim();
      const priceInr = Number(body.priceInr);
      const unit = String(body.unit || "unit").trim();

      if (!name || Number.isNaN(priceInr) || priceInr < 0) {
        return NextResponse.json({ error: "Invalid product fields" }, { status: 400 });
      }

      const id =
        String(body.id || "") ||
        `${shopId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;

      const product: Product = {
        id,
        shopId,
        name,
        priceInr,
        unit,
        inStock: body.inStock !== false,
        synonyms: Array.isArray(body.synonyms) ? body.synonyms : [name.toLowerCase()],
        category: String(body.category || "groceries"),
      };

      await upsertProduct(product);
      return NextResponse.json({ product });
    }

    if (action === "toggle_stock") {
      const shopId = String(body.shopId || "sai-kirana");
      const productId = String(body.productId || "");
      const catalog = await getCatalog(shopId);
      const existing = catalog.find((p) => p.id === productId);
      if (!existing) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
      const updated = { ...existing, inStock: !existing.inStock };
      await upsertProduct(updated);
      return NextResponse.json({ product: updated });
    }

    if (action === "delete_product") {
      const productId = String(body.productId || "");
      const deleted = await deleteProduct(productId);
      return NextResponse.json({ deleted });
    }

    if (action === "update_order_status") {
      const orderId = String(body.orderId || "");
      const status = String(body.status || "") as OrderStatus;
      const order = await updateOrderStatus(orderId, status);
      if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }
      return NextResponse.json({ order });
    }

    // Voice catalog update: e.g. "Milk ka daam 32 rupaye kar do"
    if (action === "voice_update") {
      const shopId = String(body.shopId || "sai-kirana");
      const utterance = String(body.utterance || "");
      const catalog = await getCatalog(shopId);
      const matches = matchProductsFromUtterance(utterance, catalog);
      const priceMatch = utterance.match(/\b(\d+(?:\.\d+)?)\b/);

      if (matches.length === 0 || !priceMatch) {
        return NextResponse.json({
          updated: false,
          reply: "Could not understand the product or new price. Please say, for example: Milk ka daam 32 rupaye kar do.",
        });
      }

      const product = matches[0].product;
      const newPrice = Number(priceMatch[1]);
      const updated = { ...product, priceInr: newPrice };
      await upsertProduct(updated);

      return NextResponse.json({
        updated: true,
        product: updated,
        reply: `Updated ${updated.name} price to ₹${updated.priceInr} per ${updated.unit}.`,
      });
    }

    return NextResponse.json({ error: "Unknown merchant action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Merchant API error" },
      { status: 500 }
    );
  }
}
