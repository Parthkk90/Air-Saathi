import Anthropic from "@anthropic-ai/sdk";
import {
  findNearbyShops,
  getCatalog,
  getOrCreateSession,
  getOrderById,
  getShopById,
  saveSession,
} from "./db";
import {
  detectLanguageHint,
  extractCorrectionQuantity,
  isAffirmative,
  isDiscoveryIntent,
  isNegative,
  isPriceOrAvailabilityQuestion,
  isReorderIntent,
  isThankYou,
  matchProductsFromUtterance,
  matchShopFromUtterance,
} from "./nlp";
import { computeCartTotal, initiateSimulatedPayment } from "./payments";
import { AgentTurnResponse, CartItem, Product, SessionState, Shop } from "./types";

const SYSTEM_PROMPT = `You are Air Saathi, a warm, concise voice-first shopping assistant for Indian kirana stores.
CRITICAL RULES:
1. You MUST ONLY state shop names, product prices, and stock availability that were returned by your tools (find_shops, get_catalog, check_stock). NEVER invent or guess a price or product.
2. Keep replies short (1-3 sentences), natural for spoken audio, and accessible for elderly users.
3. Understand Hindi, Marathi, Tamil, Bengali, Telugu, and English, including code-mixing like "Mujhe two milk packets aur one bread chahiye".
4. ALWAYS read back the full order and total in INR (₹) and wait for an explicit spoken "yes" before calling request_payment.
5. NEVER say "Payment successful" unless the request_payment tool returns status "success". If requiresApproval is true, say: "This order costs ₹<total>. Please approve the payment on your phone."
6. If an item is out of stock, clearly say so and suggest an in-stock alternative from the catalog.`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "find_shops",
    description: "Find nearby kirana shops sorted by distance from the user's location.",
    input_schema: {
      type: "object",
      properties: {
        lat: { type: "number" },
        lng: { type: "number" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_catalog",
    description: "Get the live product catalog and INR prices for a shop.",
    input_schema: {
      type: "object",
      properties: {
        shopId: { type: "string" },
      },
      required: ["shopId"],
    },
  },
  {
    name: "check_stock",
    description: "Check stock and price of a specific product query at the selected shop.",
    input_schema: {
      type: "object",
      properties: {
        shopId: { type: "string" },
        query: { type: "string" },
      },
      required: ["shopId", "query"],
    },
  },
  {
    name: "add_item",
    description: "Add an item and quantity to the customer's cart.",
    input_schema: {
      type: "object",
      properties: {
        shopId: { type: "string" },
        productId: { type: "string" },
        quantity: { type: "number" },
      },
      required: ["shopId", "productId", "quantity"],
    },
  },
  {
    name: "set_quantity",
    description: "Update the quantity of an item already in the cart (0 removes it).",
    input_schema: {
      type: "object",
      properties: {
        productId: { type: "string" },
        quantity: { type: "number" },
      },
      required: ["productId", "quantity"],
    },
  },
  {
    name: "confirm_order",
    description: "Move the session to CONFIRM stage and return the read-back summary and total.",
    input_schema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "request_payment",
    description:
      "Execute simulated payment ONLY after the user explicitly says yes to the order read-back.",
    input_schema: {
      type: "object",
      properties: {
        idempotencyKey: { type: "string" },
      },
    },
  },
];

function formatCartReadback(cart: CartItem[]): string {
  const parts = cart.map((item) => `${item.quantity} ${item.name}${item.quantity > 1 ? "s" : ""}`);
  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const total = computeCartTotal(cart);
  return `Your order is ${joined}. The total is ₹${total}. Would you like to proceed?`;
}

async function runRuleFallback(
  utterance: string,
  session: SessionState,
  lat?: number,
  lng?: number
): Promise<AgentTurnResponse> {
  const toolCalls: string[] = [];
  const nearbyShops = await findNearbyShops(lat, lng, 5);
  toolCalls.push("find_shops");

  const lang = detectLanguageHint(utterance);
  session.language = lang;

  // Handle thank you after DONE
  if (isThankYou(utterance)) {
    const shop = session.selectedShopId ? await getShopById(session.selectedShopId) : null;
    if (session.stage === "DONE" && shop) {
      await saveSession(session);
      return {
        reply: `You're welcome! Your order is ready for collection at ${shop.name}.`,
        language: session.language,
        session,
        nearbyShops,
        provider: "rule-fallback",
        toolCalls,
      };
    }
    await saveSession(session);
    return {
      reply: "You're welcome! Let me know if you need anything else.",
      language: session.language,
      session,
      nearbyShops,
      provider: "rule-fallback",
      toolCalls,
    };
  }

  // Handle CONFIRM stage: waiting for spoken yes or correction
  if (session.stage === "CONFIRM" && session.cart.length > 0) {
    if (isAffirmative(utterance)) {
      toolCalls.push("request_payment");
      const shopId = session.selectedShopId!;
      const idempotencyKey = `${session.id}-${session.cart.map((c) => `${c.productId}:${c.quantity}`).join(",")}-${Math.floor(Date.now() / 10000)}`;
      const { order, payment } = await initiateSimulatedPayment({
        sessionId: session.id,
        shopId,
        items: session.cart,
        spendLimitInr: session.spendLimitInr,
        idempotencyKey,
      });

      session.lastOrderId = order.id;
      if (payment.requiresApproval && payment.status === "pending") {
        session.stage = "PAYMENT";
        await saveSession(session);
        return {
          reply: `This order costs ₹${payment.amountInr}. Please approve the payment on your phone.`,
          language: session.language,
          session,
          nearbyShops,
          payment,
          requiresApproval: true,
          approvalToken: payment.approvalToken,
          provider: "rule-fallback",
          toolCalls,
        };
      }

      if (payment.status === "success") {
        session.stage = "DONE";
        session.cart = [];
        await saveSession(session);
        return {
          reply: `Payment successful. Your order has been confirmed. You can collect it from ${order.shopName}.`,
          language: session.language,
          session,
          nearbyShops,
          payment,
          provider: "rule-fallback",
          toolCalls,
        };
      }

      await saveSession(session);
      return {
        reply: "The payment could not be completed. Please try again.",
        language: session.language,
        session,
        nearbyShops,
        payment,
        provider: "rule-fallback",
        toolCalls,
      };
    }

    if (isNegative(utterance)) {
      const correctedQty = extractCorrectionQuantity(utterance);
      if (correctedQty !== null && session.cart.length > 0) {
        toolCalls.push("set_quantity");
        const catalog = session.selectedShopId ? await getCatalog(session.selectedShopId) : [];
        const matched = matchProductsFromUtterance(utterance, catalog);
        if (matched.length > 0) {
          for (const m of matched) {
            const existing = session.cart.find((c) => c.productId === m.product.id);
            if (existing) existing.quantity = m.quantity;
          }
        } else {
          // Apply correction to the last added item
          session.cart[session.cart.length - 1].quantity = correctedQty;
        }
        await saveSession(session);
        return {
          reply: formatCartReadback(session.cart),
          language: session.language,
          session,
          nearbyShops,
          catalog,
          provider: "rule-fallback",
          toolCalls,
        };
      }

      session.stage = "ORDERING";
      await saveSession(session);
      return {
        reply: "Okay, what would you like to change in your order?",
        language: session.language,
        session,
        nearbyShops,
        provider: "rule-fallback",
        toolCalls,
      };
    }
  }

  // Check if user is selecting a specific shop by name or ordinal first
  const shopMatch = matchShopFromUtterance(utterance, nearbyShops);
  if (
    shopMatch &&
    (session.stage === "IDLE" ||
      session.stage === "DISCOVER" ||
      session.stage === "SELECT_SHOP" ||
      !session.selectedShopId)
  ) {
    session.selectedShopId = shopMatch.id;
    session.stage = "ORDERING";
    const catalog = await getCatalog(shopMatch.id);
    toolCalls.push("get_catalog");
    await saveSession(session);
    return {
      reply: `Connected to ${shopMatch.name}. What would you like to ask or order?`,
      language: session.language,
      session,
      nearbyShops,
      catalog,
      provider: "rule-fallback",
      toolCalls,
    };
  }

  // Handle shop discovery
  if (isDiscoveryIntent(utterance) && !session.selectedShopId) {
    session.stage = "DISCOVER";
    await saveSession(session);
    const topTwo = nearbyShops.slice(0, 2);
    const reply =
      topTwo.length >= 2
        ? `I found two grocery shops nearby. One is ${topTwo[0].name}, and the other is ${topTwo[1].name}. Which one would you like?`
        : `I found ${topTwo[0]?.name ?? "Sai Kirana"} nearby. Would you like to order from there?`;
    return {
      reply,
      language: session.language,
      session,
      nearbyShops,
      provider: "rule-fallback",
      toolCalls,
    };
  }


  // Default to closest shop if user jumps straight into ordering/asking
  if (!session.selectedShopId && nearbyShops.length > 0) {
    // Only auto-select if they are asking about products or ordering
    const tempCatalog = await getCatalog(nearbyShops[0].id);
    const matches = matchProductsFromUtterance(utterance, tempCatalog);
    if (matches.length > 0 || isReorderIntent(utterance)) {
      session.selectedShopId = nearbyShops[0].id;
      session.stage = "ORDERING";
    } else {
      session.stage = "DISCOVER";
      await saveSession(session);
      const topTwo = nearbyShops.slice(0, 2);
      return {
        reply: `I found ${topTwo[0].name} and ${topTwo[1]?.name ?? "Fresh Mart"} nearby. Which shop would you like?`,
        language: session.language,
        session,
        nearbyShops,
        provider: "rule-fallback",
        toolCalls,
      };
    }
  }

  const shopId = session.selectedShopId!;
  const catalog = await getCatalog(shopId);
  toolCalls.push("get_catalog");

  // Reorder intent
  if (isReorderIntent(utterance) && session.lastOrderId) {
    const prevOrder = await getOrderById(session.lastOrderId);
    if (prevOrder) {
      session.cart = structuredClone(prevOrder.items);
      session.stage = "CONFIRM";
      await saveSession(session);
      return {
        reply: formatCartReadback(session.cart),
        language: session.language,
        session,
        nearbyShops,
        catalog,
        provider: "rule-fallback",
        toolCalls,
      };
    }
  }

  const matchedItems = matchProductsFromUtterance(utterance, catalog);

  if (matchedItems.length === 0) {
    await saveSession(session);
    return {
      reply: "I didn't catch the item name. Could you repeat what you'd like from the shop?",
      language: session.language,
      session,
      nearbyShops,
      catalog,
      provider: "rule-fallback",
      toolCalls,
    };
  }

  // Price / availability question without ordering
  if (isPriceOrAvailabilityQuestion(utterance) && !/\b(chahiye|want|add|order|give|dena|pahije|venum)\b/i.test(utterance)) {
    toolCalls.push("check_stock");
    const availableParts: string[] = [];
    const unavailableParts: string[] = [];
    for (const m of matchedItems) {
      if (m.product.inStock) {
        availableParts.push(`${m.product.name.toLowerCase()} for ₹${m.product.priceInr}`);
      } else {
        const alt = catalog.find((p) => p.inStock && p.category === m.product.category);
        unavailableParts.push(
          alt
            ? `${m.product.name} is out of stock, but we have ${alt.name} for ₹${alt.priceInr}`
            : `${m.product.name} is currently out of stock`
        );
      }
    }
    const reply =
      availableParts.length > 0
        ? `Yes, we have ${availableParts.join(" and ")}.${unavailableParts.length ? ` ${unavailableParts.join(". ")}.` : ""}`
        : `${unavailableParts.join(". ")}.`;
    await saveSession(session);
    return {
      reply,
      language: session.language,
      session,
      nearbyShops,
      catalog,
      provider: "rule-fallback",
      toolCalls,
    };
  }

  // Ordering items
  toolCalls.push("add_item");
  const outOfStockMessages: string[] = [];
  for (const m of matchedItems) {
    if (!m.product.inStock) {
      const alt = catalog.find((p) => p.inStock && p.category === m.product.category);
      outOfStockMessages.push(
        alt
          ? `${m.product.name} is out of stock, would you like ${alt.name} for ₹${alt.priceInr} instead?`
          : `${m.product.name} is out of stock.`
      );
      continue;
    }
    const existing = session.cart.find((c) => c.productId === m.product.id);
    if (existing) {
      existing.quantity += m.quantity;
      existing.priceInr = m.product.priceInr;
    } else {
      session.cart.push({
        productId: m.product.id,
        name: m.product.name,
        priceInr: m.product.priceInr,
        unit: m.product.unit,
        quantity: m.quantity,
      });
    }
  }

  if (session.cart.length === 0) {
    await saveSession(session);
    return {
      reply: outOfStockMessages.join(" "),
      language: session.language,
      session,
      nearbyShops,
      catalog,
      provider: "rule-fallback",
      toolCalls,
    };
  }

  session.stage = "CONFIRM";
  toolCalls.push("confirm_order");
  await saveSession(session);

  const readback = formatCartReadback(session.cart);
  const reply = outOfStockMessages.length ? `${outOfStockMessages.join(" ")} ${readback}` : readback;

  return {
    reply,
    language: session.language,
    session,
    nearbyShops,
    catalog,
    provider: "rule-fallback",
    toolCalls,
  };
}

export async function runAgentTurn(input: {
  sessionId: string;
  utterance: string;
  lat?: number;
  lng?: number;
}): Promise<AgentTurnResponse> {
  const session = await getOrCreateSession(input.sessionId);
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    return runRuleFallback(input.utterance, session, input.lat, input.lng);
  }

  try {
    const client = new Anthropic({ apiKey });
    const model = process.env.AGENT_MODEL || "claude-haiku-5-5";
    const toolCalls: string[] = [];
    let nearbyShops: Shop[] = await findNearbyShops(input.lat, input.lng, 5);
    let catalog: Product[] | undefined;
    let latestPayment: AgentTurnResponse["payment"];

    const contextSummary = `Current session state:
- stage: ${session.stage}
- selectedShopId: ${session.selectedShopId ?? "none"}
- spendLimitInr: ₹${session.spendLimitInr}
- cart: ${JSON.stringify(session.cart)}
- nearbyShops: ${nearbyShops.map((s, i) => `${i + 1}. ${s.name} (id=${s.id}, ${s.distanceMeters}m)`).join("; ")}`;

    const messages: Anthropic.MessageParam[] = [
      {
        role: "user",
        content: `${contextSummary}\n\nCustomer said: "${input.utterance}"`,
      },
    ];

    for (let step = 0; step < 5; step++) {
      const response = await client.messages.create({
        model,
        max_tokens: 400,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages,
      });

      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      if (toolUseBlocks.length === 0) {
        const textBlock = response.content.find(
          (b): b is Anthropic.TextBlock => b.type === "text"
        );
        await saveSession(session);
        return {
          reply: textBlock?.text || "How can I help you?",
          language: detectLanguageHint(input.utterance),
          session,
          nearbyShops,
          catalog,
          payment: latestPayment,
          requiresApproval: latestPayment?.requiresApproval && latestPayment?.status === "pending",
          approvalToken: latestPayment?.approvalToken,
          provider: "claude",
          toolCalls,
        };
      }

      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of toolUseBlocks) {
        toolCalls.push(block.name);
        const args = (block.input || {}) as Record<string, unknown>;
        let result: unknown = {};

        if (block.name === "find_shops") {
          nearbyShops = await findNearbyShops(
            (args.lat as number) ?? input.lat,
            (args.lng as number) ?? input.lng,
            (args.limit as number) ?? 5
          );
          session.stage = session.stage === "IDLE" ? "DISCOVER" : session.stage;
          result = nearbyShops;
        } else if (block.name === "get_catalog") {
          const shopId = String(args.shopId || session.selectedShopId || nearbyShops[0]?.id);
          session.selectedShopId = shopId;
          session.stage = "ORDERING";
          catalog = await getCatalog(shopId);
          result = catalog;
        } else if (block.name === "check_stock") {
          const shopId = String(args.shopId || session.selectedShopId);
          const cat = await getCatalog(shopId);
          catalog = cat;
          const q = String(args.query || "");
          result = matchProductsFromUtterance(q, cat).map((m) => m.product);
        } else if (block.name === "add_item") {
          const shopId = String(args.shopId || session.selectedShopId);
          session.selectedShopId = shopId;
          const cat = await getCatalog(shopId);
          catalog = cat;
          const prod = cat.find((p) => p.id === String(args.productId));
          const qty = Math.max(1, Number(args.quantity || 1));
          if (!prod) {
            result = { error: "Product not found in catalog" };
          } else if (!prod.inStock) {
            result = { error: "Product is out of stock", product: prod };
          } else {
            const existing = session.cart.find((c) => c.productId === prod.id);
            if (existing) {
              existing.quantity += qty;
              existing.priceInr = prod.priceInr;
            } else {
              session.cart.push({
                productId: prod.id,
                name: prod.name,
                priceInr: prod.priceInr,
                unit: prod.unit,
                quantity: qty,
              });
            }
            session.stage = "ORDERING";
            result = { cart: session.cart, totalInr: computeCartTotal(session.cart) };
          }
        } else if (block.name === "set_quantity") {
          const pid = String(args.productId);
          const qty = Number(args.quantity || 0);
          if (qty <= 0) {
            session.cart = session.cart.filter((c) => c.productId !== pid);
          } else {
            const item = session.cart.find((c) => c.productId === pid);
            if (item) item.quantity = qty;
          }
          result = { cart: session.cart, totalInr: computeCartTotal(session.cart) };
        } else if (block.name === "confirm_order") {
          session.stage = "CONFIRM";
          result = {
            readback: formatCartReadback(session.cart),
            totalInr: computeCartTotal(session.cart),
          };
        } else if (block.name === "request_payment") {
          if (!session.selectedShopId || session.cart.length === 0) {
            result = { error: "Cart is empty or no shop selected" };
          } else {
            const key =
              String(args.idempotencyKey || "") ||
              `${session.id}-${Date.now()}`;
            const { order, payment } = await initiateSimulatedPayment({
              sessionId: session.id,
              shopId: session.selectedShopId,
              items: session.cart,
              spendLimitInr: session.spendLimitInr,
              idempotencyKey: key,
            });
            latestPayment = payment;
            session.lastOrderId = order.id;
            if (payment.requiresApproval && payment.status === "pending") {
              session.stage = "PAYMENT";
            } else if (payment.status === "success") {
              session.stage = "DONE";
              session.cart = [];
            }
            result = { order, payment };
          }
        }

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(result),
        });
      }

      messages.push({ role: "assistant", content: response.content });
      messages.push({ role: "user", content: toolResults });
    }

    await saveSession(session);
    return runRuleFallback(input.utterance, session, input.lat, input.lng);
  } catch {
    return runRuleFallback(input.utterance, session, input.lat, input.lng);
  }
}
