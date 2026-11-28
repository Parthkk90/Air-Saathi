# Air Saathi — Voice-First Local Commerce

**Air Saathi** is a voice-first mobile web PWA where customers speak in Hindi, Marathi, Tamil, Bengali, Telugu, or English (including code-mixing such as *"Mujhe two milk packets aur one bread chahiye"*) to discover nearby shops, ask prices, order, and pay with simulated INR—without navigating a shopping app.

## Quick Start with Docker Compose

From the repository root, start the app with **no extra steps**:

```bash
docker compose up --build
```

Then open:
- **Customer Voice App:** `http://localhost:3000`
- **Merchant Dashboard:** `http://localhost:3000/merchant` (Demo PIN: `1234`)
- **Receipts & Order History:** `http://localhost:3000/history`
- **Health Check:** `http://localhost:3000/api/health`

The app works out-of-the-box with **zero API keys** (using Browser Web Speech API / `speechSynthesis`, the built-in code-mixed intent parser, and local JSON persistence). To enable Sarvam, Claude, or Supabase, set the environment variables below in `.env` at the repo root or in your shell.

## Environment Variables & API Keys

All variables are optional for local demo mode (fallbacks activate automatically). Never commit `.env`.

| Variable | Purpose | Required for Production |
| --- | --- | --- |
| `SARVAM_API_KEY` | Sarvam **Saaras v4** (`codemix` STT) and **Bulbul v3** (TTS) | Recommended |
| `STT_PROVIDER` | `sarvam` \| `openai` \| `browser` (default: `sarvam`) | No |
| `TTS_PROVIDER` | `sarvam` \| `browser` (default: `sarvam`) | No |
| `STT_CONFIDENCE_THRESHOLD` | Minimum STT confidence before asking to repeat (default: `0.6`) | No |
| `SILENCE_PROMPT_SECONDS` | First silence check-in wait (default: `8`) | No |
| `SILENCE_IDLE_SECONDS` | Auto-stop listening timeout (default: `30`) | No |
| `OPENAI_API_KEY` | Optional STT fallback using `gpt-transcribe` | No |
| `WHISPER_SERVICE_URL` | Optional self-hosted `faster-whisper` `/transcribe` URL | No |
| `ANTHROPIC_API_KEY` | Claude Haiku 5.5 agent brain with 7 catalog/order/payment tools | Recommended |
| `AGENT_MODEL` | Anthropic model ID (default: `claude-haiku-5-5`) | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (optional; falls back to local JSON) | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key for Postgres/PostGIS queries | No |
| `DATABASE_URL` | Postgres connection string | No |
| `PAYMENT_MODE` | `simulated` (default) \| `razorpay_test` | No |
| `PAYMENT_SIM_SECRET` | HMAC-SHA256 secret for signing over-limit approval tokens | No |
| `DEFAULT_SPEND_LIMIT_INR` | Per-order spending limit before phone approval (default: `500`) | No |
| `DEMO_LAT` / `DEMO_LNG` | Fallback Pune coordinates (`18.5204`, `73.8567`) if GPS is denied | No |
| `MERCHANT_DEMO_PIN_HASH` | SHA-256 hash of Merchant Dashboard PIN (default hashes `1234`) | No |

## What the App Includes

- **5 Geo-Tagged Pune Agents:**
  1. **Sai Kirana** (`18.5210, 73.8570`) — 12 grocery items
  2. **Fresh Mart** (`18.5235, 73.8595`) — 12 grocery items
  3. **Gupta General Store** (`18.5280, 73.8640`) — 12 grocery items
  4. **Tanishka Cakes & Cafe** (`18.4525299, 73.8793442`) — 42 cafe menu items
  5. **Amul Ice Cream Parlour** (`18.4530148, 73.879137`) — 16 ice cream & dessert items
- **Voice-First Loop:** `getUserMedia` (noise suppression, echo cancellation, auto gain) → `/api/stt` (Sarvam Saaras v4 → `gpt-transcribe` → self-hosted Whisper → Browser Web Speech API) → `/api/agent` (Claude Haiku 5.5 with 7 tools + code-mixed rule fallback) → `/api/tts` (Sarvam Bulbul v3 → Browser `speechSynthesis`).
- **Simulated Payments & Guardrails:** `created → pending → success / failed` state machine, idempotency keys, read-back confirmation before payment, spending limit enforcement (default ₹500, demo ₹80 toggle) with HMAC-signed phone approval, and `"Payment successful"` spoken only after `status === "success"`.
- **Merchant Dashboard (`/merchant`):** PIN login (`1234`), live incoming orders (`new → ready → collected`), product CRUD, one-tap stock toggle, and voice price updates (`"Milk ka daam 32 rupaye kar do"`).

## Running Tests

```bash
pnpm install
pnpm test
```
