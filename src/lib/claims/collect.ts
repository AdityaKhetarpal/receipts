// Gather the CoinGecko data a set of claims needs, at the post's time where history
// exists. Every call goes into the same Ledger as the memo agent, so each verdict
// can point at the exact response and JSON path it used.

import { cgGet, ok } from "../coingecko";
import { Ledger, resolvePath } from "../ledger";
import type { ClaimKind } from "./types";

const NET = "solana";
const T = "/onchain/networks/{network}/tokens/{address}";
const OHLCV = "/onchain/networks/{network}/tokens/{token_address}/ohlcv/{timeframe}";

export type Progress = (msg: string) => void;

const NEEDS_POOLS = new Set<ClaimKind>(["liquidity_usd", "lp_locked_pct"]);
const NEEDS_HOURLY = new Set<ClaimKind>(["price_usd", "market_cap_usd", "fdv_usd", "volume_24h_usd", "price_change_pct"]);

/**
 * @param postedAt ISO time of the post, or null to check against live data only.
 */
export async function collectForClaims(
  ledger: Ledger,
  address: string,
  kinds: Set<ClaimKind>,
  postedAt: string | null,
  progress: Progress = () => {},
) {
  const v = { network: NET, address };
  const tv = { network: NET, token_address: address };

  progress("Fetching the token's market data and security info");
  const [token] = await Promise.all([cgGet(ledger, "token", T, v), cgGet(ledger, "info", `${T}/info`, v)]);
  if (!ok(token)) {
    throw new Error(token.status === 404 ? "CoinGecko has no Solana token at this address." : `CoinGecko token lookup failed (HTTP ${token.status}).`);
  }

  const calls: Promise<unknown>[] = [];
  const postSec = postedAt ? Math.floor(new Date(postedAt).getTime() / 1000) : null;
  const ageDays = postSec ? (Date.now() / 1000 - postSec) / 86400 : 0;

  // Listed coins: CoinGecko's coin-wide hourly market cap and 24h volume (all markets), up to the post.
  const coinId = resolvePath(token.response, "data.attributes.coingecko_coin_id");
  if (postSec && typeof coinId === "string" && coinId && (kinds.has("market_cap_usd") || kinds.has("volume_24h_usd"))) {
    progress("Fetching CoinGecko's market cap and volume history for this coin");
    // A 2-day range returns hourly points (docs: coins-id-market-chart-range).
    calls.push(cgGet(ledger, "coin_chart", "/coins/{id}/market_chart/range", { id: coinId }, { vs_currency: "usd", from: postSec - 2 * 86400, to: postSec + 60 }));
  }

  if (kinds.has("holders") && postSec) {
    progress("Fetching the holder count history");
    // days=7 returns every snapshot, 30 is daily, max is weekly (docs: token-holders-chart).
    const days = ageDays <= 6.5 ? "7" : ageDays <= 29 ? "30" : "max";
    calls.push(cgGet(ledger, "holders_chart", "/onchain/networks/{network}/tokens/{token_address}/holders_chart", tv, { days }));
  }

  if ([...kinds].some((k) => NEEDS_POOLS.has(k))) {
    progress("Fetching the token's pools");
    calls.push(
      cgGet(ledger, "pools", "/onchain/networks/{network}/tokens/{token_address}/pools", tv, { page: 1 }).then(async (pools) => {
        if (!kinds.has("lp_locked_pct") || !ok(pools)) return;
        // locked_liquidity_percentage is documented on the single-pool endpoint; read it for the biggest pool.
        const first = resolvePath(pools.response, "data[0].attributes.address");
        if (typeof first === "string") {
          await cgGet(ledger, "top_pool", "/onchain/networks/{network}/pools/{address}", { network: NET, address: first });
        }
      }),
    );
  }

  // Price history ends at the post (or now, when no post time is known).
  const refSec = postSec ?? Math.floor(Date.now() / 1000);
  const needsHourly = (postSec && [...kinds].some((k) => NEEDS_HOURLY.has(k))) || kinds.has("price_change_pct");
  if (needsHourly) {
    progress(postSec ? "Fetching hourly prices up to the moment of the post" : "Fetching recent hourly prices");
    // 25 hourly candles, newest first; the first one is the hour the post was made in.
    calls.push(cgGet(ledger, "ohlcv_hour", OHLCV, { ...tv, timeframe: "hour" }, { before_timestamp: refSec + 1, limit: 25, currency: "usd" }));
  }
  if (kinds.has("price_change_pct")) {
    // 8 daily candles for "this week" claims.
    calls.push(cgGet(ledger, "ohlcv_day", OHLCV, { ...tv, timeframe: "day" }, { before_timestamp: refSec + 1, limit: 8, currency: "usd" }));
  }

  await Promise.all(calls);
}
