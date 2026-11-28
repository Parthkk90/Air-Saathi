import { Product, Shop, SupportedLanguage } from "./types";

const NUMBER_WORDS: Record<string, number> = {
  // English
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  // Hindi / Hinglish
  ek: 1,
  aik: 1,
  do: 2,
  dono: 2,
  teen: 3,
  tin: 3,
  chaar: 4,
  char: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  // Marathi
  don: 2,
  saha: 6,
  dahaa: 10,
  // Tamil
  onnu: 1,
  rendu: 2,
  moonu: 3,
  naalu: 4,
  anju: 5,
  // Bengali
  dui: 2,
  pach: 5,
  // Telugu
  okati: 1,
  moodu: 3,
  nalugu: 4,
  aidu: 5,
};

const ORDINAL_MAP: Record<string, number> = {
  first: 0,
  "1st": 0,
  "1": 0,
  pehla: 0,
  pehli: 0,
  pahila: 0,
  pahili: 0,
  second: 1,
  "2nd": 1,
  "2": 1,
  dusra: 1,
  dusri: 1,
  doosra: 1,
  doosri: 1,
  third: 2,
  "3rd": 2,
  "3": 2,
  teesra: 2,
  teesri: 2,
  tisra: 2,
  tisri: 2,
};

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[₹.,!?;:'"()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectLanguageHint(text: string): SupportedLanguage {
  if (/[\u0900-\u097F]/.test(text)) {
    // Devanagari: check common Marathi markers vs Hindi
    if (/(आहे|नाही|पाहिजे|दोन|तीन|साखर|दूध)/.test(text)) return "mr-IN";
    return "hi-IN";
  }
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
  if (/[\u0980-\u09FF]/.test(text)) return "bn-IN";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";

  const lower = text.toLowerCase();
  if (/\b(mujhe|chahiye|aur|ek|haan|nahi|kitna|rupaye|daam|pehli|dusri)\b/.test(lower)) {
    return "hi-IN";
  }
  if (/\b(pahije|don|ahe|kaka)\b/.test(lower)) {
    return "mr-IN";
  }
  if (/\b(rendu|onnu|venum)\b/.test(lower)) {
    return "ta-IN";
  }
  return "en-IN";
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function parseQuantityToken(token: string): number | null {
  const clean = token.toLowerCase().trim();
  if (/^\d+$/.test(clean)) {
    const n = parseInt(clean, 10);
    return n > 0 && n <= 99 ? n : null;
  }
  return NUMBER_WORDS[clean] ?? null;
}

export function matchShopFromUtterance(text: string, shops: Shop[]): Shop | null {
  const norm = normalizeText(text);

  // Check exact or partial shop name
  for (const shop of shops) {
    const shopNorm = normalizeText(shop.name);
    if (norm.includes(shopNorm)) return shop;
    const firstWord = shopNorm.split(" ")[0];
    if (firstWord.length >= 3 && norm.split(" ").includes(firstWord)) {
      return shop;
    }
  }

  // Check ordinals ("the first one", "pehli wali", "second")
  const tokens = norm.split(" ");
  for (const token of tokens) {
    if (token in ORDINAL_MAP) {
      const idx = ORDINAL_MAP[token];
      if (idx >= 0 && idx < shops.length) {
        return shops[idx];
      }
    }
  }

  return null;
}

export interface ParsedItemMatch {
  product: Product;
  quantity: number;
  confidence: number;
}

export function matchProductsFromUtterance(
  text: string,
  catalog: Product[]
): ParsedItemMatch[] {
  const norm = normalizeText(text);
  const tokens = norm.split(" ");
  const results: Map<string, ParsedItemMatch> = new Map();

  // Split by common conjunctions so quantities bind to the right product
  const clauses = norm.split(/\b(?:and|aur|ani|va|plus|,)\b/).map((c) => c.trim());

  for (const clause of clauses) {
    if (!clause) continue;
    const cTokens = clause.split(" ").filter(Boolean);

    // Find quantity in clause
    let qty = 1;
    for (const t of cTokens) {
      const parsed = parseQuantityToken(t);
      if (parsed !== null) {
        qty = parsed;
        break;
      }
    }

    // Find best matching product in this clause
    let bestProduct: Product | null = null;
    let bestScore = 0;

    for (const product of catalog) {
      const candidates = [
        normalizeText(product.name),
        ...product.synonyms.map(normalizeText),
      ];

      for (const cand of candidates) {
        if (!cand) continue;
        if (clause.includes(cand)) {
          const score = 2 + cand.length / 100;
          if (score > bestScore) {
            bestScore = score;
            bestProduct = product;
          }
        } else {
          // Token-level fuzzy match
          const candWords = cand.split(" ");
          for (const cw of candWords) {
            if (cw.length < 3) continue;
            for (const ct of cTokens) {
              if (ct.length < 3) continue;
              const dist = levenshtein(cw, ct);
              const maxLen = Math.max(cw.length, ct.length);
              const sim = 1 - dist / maxLen;
              if (sim >= 0.75 && sim > bestScore) {
                bestScore = sim;
                bestProduct = product;
              }
            }
          }
        }
      }
    }

    if (bestProduct) {
      const existing = results.get(bestProduct.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        results.set(bestProduct.id, {
          product: bestProduct,
          quantity: qty,
          confidence: bestScore,
        });
      }
    }
  }

  // Also check whole utterance if clauses didn't catch multi-word product names
  if (results.size === 0 && tokens.length > 0) {
    for (const product of catalog) {
      const candidates = [normalizeText(product.name), ...product.synonyms.map(normalizeText)];
      for (const cand of candidates) {
        if (cand && norm.includes(cand)) {
          results.set(product.id, { product, quantity: 1, confidence: 0.9 });
          break;
        }
      }
    }
  }

  return Array.from(results.values());
}

export function isAffirmative(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(yes|yeah|yep|haan|ha|hanji|ji|confirm|proceed|pay|ok|okay|theek hai|thik hai|karo|kar do|ho|chalega)\b/.test(
    norm
  );
}

export function isNegative(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(no|nope|nahi|na|cancel|stop|mat|nako|vendam)\b/.test(norm);
}

export function extractCorrectionQuantity(text: string): number | null {
  const norm = normalizeText(text);
  // e.g. "no, three", "nahi teen", "make it 3", "change to 4"
  const tokens = norm.split(" ");
  for (const t of tokens) {
    const q = parseQuantityToken(t);
    if (q !== null) return q;
  }
  return null;
}

export function isDiscoveryIntent(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(find|nearby|shop|shops|store|stores|kirana|grocery|cafe|cake|cakes|bakery|ice cream|parlour|parlor|dessert|dukaan|dukan|paas|kahan)\b/.test(
    norm
  );
}

export function isPriceOrAvailabilityQuestion(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(do you have|have|available|price|cost|kitna|kitne|daam|rate|bhav|kya hai|hai kya|milega)\b/.test(
    norm
  );
}

export function isReorderIntent(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(same as last time|repeat last order|reorder|pichla order)\b/.test(norm);
}

export function isThankYou(text: string): boolean {
  const norm = normalizeText(text);
  return /\b(thank you|thanks|dhanyawad|shukriya|dhanyavad)\b/.test(norm);
}
