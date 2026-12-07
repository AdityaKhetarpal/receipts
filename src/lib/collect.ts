// Step 1 of a run: gather everything from CoinGecko into the ledger.
// The agent decides on its own which follow-up calls to make
// (e.g. which category to pull comparables from), and logs every call.

import { cgGet, ok } from "./coingecko";
import { Ledger, resolvePath } from "./ledger";

export const NETWORK = "solana";
const T = "/onchain/networks/{network}/tokens/{address}";

export type Progress = (msg: string) => void;

export async function collect(ledger: Ledger, address: string, progress: Progress = () => {}) {
  const v = { network: NETWORK, address };

  progress("Fetching token market data and security info");
  // Independent calls run in parallel.
  const [token] = await Promise.all([
    cgGet(ledger, "token", T, v),
    cgGet(ledger, "info", `${T}/info`, v),
  ]);
  if (!ok(token)) {
    throw new Error(
      token.status === 404
        ? "CoinGecko has no Solana token at this address."
        : `CoinGecko token lookup failed (HTTP ${token.status}).`,
    );
  }

  progress("Fetching holders, pools and 30-day price history");
  await Promise.all([
    // Solana max for holders is 40 (docs: top-token-holders-token-address).
    cgGet(ledger, "top_holders", `${T}/top_holders`, v, { holders: 40 }),
    cgGet(ledger, "pools", "/onchain/networks/{network}/tokens/{token_address}/pools", { network: NETWORK, token_address: address }, { page: 1 }),
    // Daily candles, newest first. limit 31 gives today plus 30 prior closes.
    cgGet(ledger, "ohlcv_day", "/onchain/networks/{network}/tokens/{token_address}/ohlcv/{timeframe}", { network: NETWORK, token_address: address, timeframe: "day" }, { limit: 31, currency: "usd" }),
    cgGet(ledger, "holders_chart", "/onchain/networks/{network}/tokens/{token_address}/holders_chart", { network: NETWORK, token_address: address }, { days: 30 }),
  ]);

  await collectComparables(ledger, address, progress);
}

// Comparables: tokens in the same GeckoTerminal category, on Solana.
async function collectComparables(ledger: Ledger, address: string, progress: Progress) {
  const info = ledger.byRole("info");
  const cats = (ok(info) ? resolvePath(info!.response, "data.attributes.gt_category_ids") : null) as string[] | null;
  if (!cats || cats.length === 0) {
    progress("No category on CoinGecko, so no comparables");
    return;
  }

  const peers = new Set<string>();
  for (const cat of cats.slice(0, 3)) {
    progress(`Finding comparables in category "${cat}"`);
    const e = await cgGet(ledger, `category_pools:${cat}`, "/onchain/categories/{category_id}/pools", { category_id: cat }, { include: "base_token,network", sort: "h24_volume_usd_desc" });
    if (!ok(e)) continue;
    const pools = (resolvePath(e.response, "data") as Array<{ relationships?: { base_token?: { data?: { id?: string } }; network?: { data?: { id?: string } } } }>) ?? [];
    for (const p of pools) {
      if (p.relationships?.network?.data?.id !== NETWORK) continue;
      const id = p.relationships?.base_token?.data?.id ?? "";
      const addr = id.startsWith(`${NETWORK}_`) ? id.slice(NETWORK.length + 1) : "";
      if (addr && addr !== address) peers.add(addr);
    }
    if (peers.size >= 30) break;
  }

  // The multi endpoint takes up to 30 addresses on Demo (50 on Analyst).
  const list = [...peers].slice(0, 30);
  if (list.length === 0) {
    progress("Category has no other Solana tokens, so no comparables");
    return;
  }
  progress(`Fetching market data for ${list.length} comparable tokens`);
  await cgGet(ledger, "comparables", "/onchain/networks/{network}/tokens/multi/{addresses}", { network: NETWORK, addresses: list.join(",") });
}
