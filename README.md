# Receipts

**Token due diligence where every number has a receipt.**

Paste a Solana token address, pay a small USDC fee with Solana Pay or a Blink, and an agent gathers live CoinGecko data and writes a short research memo on the token. Every figure in the memo is footnoted to the exact CoinGecko API call and timestamp it came from. A deterministic verifier, not the LLM, checks every figure against the logged API responses before the memo can be shown as **verified**.

Built for the CoinGecko **AI Agents** track of the Long Tail Solana hackathon (Superteam Earn).

![Verified memo](docs/screenshot-memo.png)

## What makes it different

Most AI research tools ask you to trust the model. Receipts doesn't.

1. **Every API response is logged** to a ledger with its endpoint, parameters, timestamp and raw JSON.
2. **All arithmetic happens in code.** Top-10 holder share, liquidity-to-market-cap, 7-day and 30-day change, and percentiles against same-category tokens are computed in TypeScript, and each metric records its formula and inputs.
3. **The writer sees only the ledger** and must return structured JSON. By default a deterministic template writer turns the ledger into the memo, with no LLM and no extra key. An optional LLM writer (Gemini or Claude) gets the same ledger, the same schema and the same verifier. Every figure is a *claim* with a source: a ledger id plus a JSON path, or a derived-metric id. The prose itself may contain no digits: figures appear only as `{{c3}}` placeholders that the UI fills from verified claims.
4. **A deterministic verifier** resolves every claim against the ledger with rounding-aware tolerance, and scans the prose for any figure that isn't a claim. On failure, the memo is regenerated with the failures listed (up to 2 retries). If it still fails, the memo is shown in red as **NOT VERIFIED**, with the failing claims named.
5. **Anyone can re-check a memo.** Click "Tamper with a figure" in the UI and watch the verifier reject it, or download the receipt bundle and re-verify it offline with no keys and no network: `npx tsx scripts/verify-bundle.mts receipt.json`.

6. **It keeps watching.** Pay once for a watch and the agent re-checks the token every day on its own for a week. It saves each new memo and compares it with the previous one: every changed figure shows its value and source in both memos, and fixed rules in code raise flags (see below).
7. **It remembers you without an account.** Your wallet is the login. Every memo it paid for is saved, and when you check the same token again the memo opens with "What changed since your last memo".

![Tamper test](docs/screenshot-tamper.png)

## Quick start

Requirements: Node.js 20+ and a CoinGecko API key (Demo or Pro/Analyst).

```bash
git clone https://github.com/AdityaKhetarpal/receipts.git
cd receipts
npm install
cp .env.example .env      # then add your COINGECKO_API_KEY (and set COINGECKO_API_PLAN=demo for a Demo key)
npm run dev               # open http://localhost:3000
```

With only a CoinGecko key, the app runs end to end using the **template writer**: deterministic rules write the memo, and it goes through the same verifier. Optionally, set `MEMO_WRITER=gemini` with a `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey), or `MEMO_WRITER=claude` with an `ANTHROPIC_API_KEY`, to have an LLM write the prose. If the chosen model errors (busy, rate-limited, broken JSON), the next writer takes over: Groq's free tier (`GROQ_API_KEY` from [console.groq.com](https://console.groq.com/keys), model `openai/gpt-oss-120b`), then the template. The memo records which writer produced it, and every writer goes through the same verifier.

`PAYMENT_MODE=off` (the default in `.env.example`) skips payment for local judging. Set `PAYMENT_MODE=devnet` and `RECEIPTS_RECIPIENT=<your devnet wallet>` to require a devnet USDC payment per memo.

Other commands:

```bash
npm test                                                   # verifier unit tests
npx tsx --env-file=.env scripts/run-cli.mts <mint>         # run the agent in the terminal, save receipt-<mint>.json
npx tsx scripts/verify-bundle.mts receipt-<mint>.json      # re-verify a receipt offline
npx tsx --env-file=.env scripts/save-examples.mts          # save receipts for example tokens that have none yet
```

Or run it in GitHub: add a repository secret `COINGECKO_API_KEY`, then Actions > **Save example receipts** > Run workflow. It commits the new receipts to a review branch (the branch you ran it from, or `example-receipts` when run from main), so you can check them in the Vercel preview before merging.

## How CoinGecko API is used

CoinGecko is the only data source. All calls use the onchain (GeckoTerminal) endpoints with network `solana`. Each endpoint was confirmed against [docs.coingecko.com](https://docs.coingecko.com) before the fetch code was written.

| Ledger role | Endpoint | Used for |
|---|---|---|
| `token` | `GET /onchain/networks/solana/tokens/{address}` | Price, FDV, market cap, total DEX liquidity, 24h volume |
| `info` | `GET /onchain/networks/solana/tokens/{address}/info` | Mint authority, freeze authority, honeypot flag, holder count, GT categories |
| `top_holders` | `GET /onchain/networks/solana/tokens/{address}/top_holders?holders=40` | Top-10 holder share |
| `holders_chart` | `GET /onchain/networks/solana/tokens/{address}/holders_chart?days=30` | Holder count change |
| `pools` | `GET /onchain/networks/solana/tokens/{address}/pools` | Liquidity concentration across pools |
| `ohlcv_day` | `GET /onchain/networks/solana/tokens/{address}/ohlcv/day?limit=31` | 7-day and 30-day price change |
| `category_pools:*` | `GET /onchain/categories/{category_id}/pools` | Finding same-category Solana peers |
| `comparables` | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Peer liquidity, volume and FDV for percentiles |

The agent decides on its own which category to use for comparables, drops peers with under $10k of liquidity, and logs failed calls too, so a missing source shows up as "data unavailable" instead of a guess. "Data by CoinGecko API" attribution appears wherever data is shown.

## How Solana is used

- **Solana Pay:** each memo is unlocked by a small USDC transfer request (`solana:` URL and QR code) with a unique reference key and an SPL Memo `receipts:<token mint>`.
- **Blink (Solana Action):** `GET/POST /api/actions/receipts` builds the same USDC transfer for any Blink client, with `actions.json` and action chaining to a "Open memo" link after signing.
- **Two products, one payment rail:** the SPL Memo says what was bought. `receipts:<mint>` is one memo (0.5 USDC). `receipts-watch:<mint>` is a memo now plus a daily re-check for 7 days (2 USDC). The Blink offers both.
- **Wallet as identity:** the payer's address, read from the confirmed transaction, keys the memo history at `/wallet/<address>`. Nothing is stored that is not already public on-chain.
- **On-chain payment check:** before running, the server reads the confirmed transaction from Solana and checks the recipient, the USDC mint, the amount received, the memo (which says which token was paid for) and that the payment is less than 24 hours old.
- **Token data:** every token analysed is an SPL token on Solana, including its mint and freeze authorities.

Payments run on **devnet** with Circle's devnet USDC (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`). Get test USDC at [faucet.circle.com](https://faucet.circle.com) and test SOL at [faucet.solana.com](https://faucet.solana.com).

## Architecture

```
token address ─► [Solana Pay / Blink payment] ─► on-chain payment check
                                                     │
            ┌────────────────────────────────────────┘
            ▼
  collect.ts   8 CoinGecko calls ──► Ledger (A1..A8: endpoint, params, timestamp, raw JSON)
  metrics.ts   arithmetic in code ──► Ledger (D:...: formula, inputs, value, unit)
  template-writer.ts / memo.ts   rules (default) or an LLM read the ledger ──► structured memo: claims + {{placeholder}} prose
  verifier.ts  resolve every claim, compare with tolerance, scan prose for stray figures
                 ├─ pass ──► VERIFIED memo with footnotes
                 └─ fail ──► regenerate with failures listed (max 2 retries) ──► else NOT VERIFIED
```

Key files: `src/lib/ledger.ts`, `src/lib/collect.ts`, `src/lib/metrics.ts`, `src/lib/memo.ts`, `src/lib/verifier.ts`, `src/lib/solana.ts`, `src/app/api/run/route.ts`, `src/app/api/actions/receipts/route.ts`.

### Saved memos, "what changed" and the daily watch

- Every paid memo is saved under its payment signature (`/m/<signature>`, private Vercel Blob store; `.data/` when run locally). Records are written once and never overwritten.
- `src/lib/changes.ts` compares two saved memos on ten figures (price, market cap, liquidity, holders, top-10 share, liquidity/market cap, largest pool share, mint and freeze authority, honeypot flag). Each value is read from the same ledger entry the memo cites, in each memo.
- Flags are fixed thresholds, not model judgement: liquidity down 25% or more (red) or 10% (amber); top-10 share up 3 points (red); mint or freeze authority re-enabled, or a honeypot flag (red); holders down 2%, price down 20%, largest pool share up 10 points, or a worse verdict (amber).
- `/api/cron/watch` runs daily at 06:00 UTC (Vercel Cron, `vercel.json`, authorised by `CRON_SECRET`). For each active watch it runs the whole agent again, verifies the memo, saves it and stores the comparison. `/w/<signature>` shows the timeline.

### Verifier rules

- The claim's `source.ref` must exist in the ledger, and an API source must have returned HTTP 200.
- The JSON path must resolve to a value, and a derived metric must have been computed and match the claim's unit.
- Numbers must equal the source when rounded to the precision they are written in, and be within 1% of it, so a claim needs about 3 significant figures. Text values must match exactly, ignoring case.
- The prose may contain no figures except `{{claim}}` placeholders. Fixed phrases such as "top 10", "24h" or "7-day" are allowed.
- All seven sections (Snapshot, Liquidity, Holder concentration, Security flags, Versus comparables, Risks, Verdict) must appear exactly once.

## Limitations

- Top-holder data is in beta at CoinGecko, and large holders can be exchanges or pools. The memo says so instead of labelling wallets.
- Comparables come from GeckoTerminal categories, which can be loose. Peers with under $10k of liquidity are dropped, and with fewer than three peers the memo says no comparison is possible.
- Watch alerts appear on the watch page and in the wallet's history; there are no push notifications yet.
- Payments are devnet only. This is a research aid, not financial advice.

## License

MIT
