// The judge: deterministic code, no LLM. Turns each extracted claim plus the
// ledger into True / False / Can't check, with the exact sources it used.
//
// Rules that keep verdicts fair to the poster:
//  - People round, so a claim gets a tolerance (its own rounding, at most 15%,
//    at least 5%; or 2 percentage points for shares). "Over"/"under" claims get
//    2% (or 2 points) of slack.
//  - A figure is judged at the post's time only where CoinGecko has history:
//    price, market cap / FDV (price x supply), volume, price change, holder count.
//  - Figures with no history (top-10 share, liquidity, LP lock, dev holding) are
//    only judged against live data when the post is under two hours old.
//    Otherwise: "Can't check", with today's value shown for context. Never False
//    across a time gap.
//  - Mint and freeze authority are the exception: once revoked they can't be
//    turned back on, so "not revoked today" proves "not revoked at the post".

import { Ledger, resolvePath, toNumber, type ApiEntry } from "../ledger";
import { formatValue } from "../format";
import type { Basis, ClaimResult, ExtractedClaim, Source, Verdict } from "./types";

const RECENT_SECONDS = 2 * 3600;

type Candle = [number, number, number, number, number, number]; // ts, open, high, low, close, volume

interface Ctx {
  ledger: Ledger;
  postSec: number | null;
  nowSec: number;
}

const api = (l: Ledger, role: string): ApiEntry | undefined => {
  const e = l.byRole(role);
  return e && e.status === 200 ? e : undefined;
};

function read(l: Ledger, role: string, path: string): { value: unknown; source: Source } | null {
  const e = api(l, role);
  if (!e) return null;
  const value = resolvePath(e.response, path);
  if (value === undefined) return null;
  return { value, source: { ref: e.id, path, value } };
}

function candles(l: Ledger, role: string): { list: Candle[]; entry: ApiEntry } | null {
  const e = api(l, role);
  if (!e) return null;
  const list = resolvePath(e.response, "data.attributes.ohlcv_list") as Candle[] | undefined;
  return list && list.length ? { list, entry: e } : null;
}

const candleSource = (e: ApiEntry, i: number, field: number): Source => ({
  ref: e.id,
  path: `data.attributes.ohlcv_list[${i}][${field}]`,
  value: (resolvePath(e.response, `data.attributes.ohlcv_list[${i}]`) as Candle)[field],
});

// ---------- tolerance ----------

const SHARE_KINDS = new Set(["top10_pct", "dev_holding_pct", "lp_locked_pct"]);

export function toleranceFor(c: ExtractedClaim): number {
  const v = Math.abs(c.value ?? 0);
  if (SHARE_KINDS.has(c.kind)) return Math.max(2, c.precision ?? 0);
  if (c.kind === "price_change_pct") return Math.max(5, Math.min(c.precision ?? 0, 0.15 * v), 0.05 * v);
  return Math.max(0.05 * v, Math.min(c.precision ?? 0, 0.15 * v));
}

/** Compare a stated number with the data. `range` widens "actual" (e.g. a candle's low..high). */
export function compare(c: ExtractedClaim, actual: number, range?: [number, number]): { verdict: Verdict; accepted: [number, number] } {
  const v = c.value ?? 0;
  const tol = toleranceFor(c);
  const lo = range ? Math.min(range[0], actual) : actual;
  const hi = range ? Math.max(range[1], actual) : actual;
  // "Over"/"under" claims get a little slack too: 2 points for shares, 2% otherwise.
  const slack = SHARE_KINDS.has(c.kind) ? 2 : 0.02 * Math.abs(v);
  if (c.comparator === "at_least") {
    const ok = hi >= v - slack;
    return { verdict: ok ? "true" : "false", accepted: [v, Infinity] };
  }
  if (c.comparator === "at_most") {
    const ok = lo <= v + slack;
    return { verdict: ok ? "true" : "false", accepted: [-Infinity, v] };
  }
  const ok = hi >= v - tol && lo <= v + tol;
  return { verdict: ok ? "true" : "false", accepted: [v - tol, v + tol] };
}

// ---------- helpers for wording ----------

const usd = (n: number) => formatValue(n, "usd");
const pct = (n: number) => `${n.toFixed(n !== 0 && Math.abs(n) < 1 ? 2 : 1)}%`;
const count = (n: number) => formatValue(n, "count");
const when = (sec: number) => new Date(sec * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const stated = (c: ExtractedClaim, fmt: (n: number) => string) =>
  c.comparator === "at_least" ? `at least ${fmt(c.value ?? 0)}` : c.comparator === "at_most" ? `at most ${fmt(c.value ?? 0)}` : `about ${fmt(c.value ?? 0)}`;

function result(c: ExtractedClaim, verdict: Verdict, basis: Basis, actual: ClaimResult["actual"], reason: string, sources: Source[], extra: Partial<ClaimResult> = {}): ClaimResult {
  return { claim: c, verdict, basis, actual, reason, sources, ...extra };
}

const cant = (c: ExtractedClaim, reason: string, sources: Source[] = [], actual: ClaimResult["actual"] = null, basis: Basis = "none") =>
  result(c, "cant_check", basis, actual, reason, sources);

// A live-only figure: judge it only if the post is fresh (or has no time).
function liveOnly(ctx: Ctx, c: ExtractedClaim, actual: number, src: Source[], fmt: (n: number) => string, what: string): ClaimResult {
  const age = ctx.postSec ? ctx.nowSec - ctx.postSec : 0;
  if (ctx.postSec && age > RECENT_SECONDS) {
    return cant(c, `CoinGecko keeps no history of ${what}, so the value at the time of the post is unknown. Today it is ${fmt(actual)}.`, src, actual, "live");
  }
  const { verdict, accepted } = compare(c, actual);
  const lead = verdict === "true" ? "Matches" : "Does not match";
  const tail = ctx.postSec ? " (the post is under two hours old, so live data is used)" : " (no post time given, so this is today's data)";
  return result(c, verdict, "live", actual, `${lead}: ${what} is ${fmt(actual)}, the post says ${stated(c, fmt)}${tail}.`, src, { accepted });
}

// ---------- per-kind judges ----------

function authority(ctx: Ctx, c: ExtractedClaim, field: "mint_authority" | "freeze_authority", label: string): ClaimResult {
  const r = read(ctx.ledger, "info", `data.attributes.${field}`);
  if (!r || r.value === null) return cant(c, `CoinGecko does not report the ${label} for this token.`, r ? [r.source] : []);
  const revoked = r.value === "no";
  const age = ctx.postSec ? ctx.nowSec - ctx.postSec : 0;
  if (!revoked) {
    return result(c, "false", ctx.postSec ? "at_post_time" : "live", "not revoked",
      `The ${label} is still active today. Revoking it can't be undone, so it was not revoked when this was posted either.`, [r.source]);
  }
  if (ctx.postSec && age > RECENT_SECONDS) {
    return cant(c, `The ${label} is revoked today, but CoinGecko doesn't say when, so it may have been revoked after the post.`, [r.source], "revoked", "live");
  }
  return result(c, "true", "live", "revoked", `The ${label} is revoked.`, [r.source]);
}

function holders(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  if (ctx.postSec) {
    const e = api(ctx.ledger, "holders_chart");
    const list = e ? (resolvePath(e.response, "data.attributes.token_holders_list") as [string, number][] | undefined) : undefined;
    if (!e || !list?.length) return cant(c, "CoinGecko has no holder history for this token.");
    let best = -1;
    for (let i = 0; i < list.length; i++) {
      const t = Date.parse(list[i][0]) / 1000;
      if (t <= ctx.postSec && (best < 0 || t > Date.parse(list[best][0]) / 1000)) best = i;
    }
    const gapLimit = (e.params.days === "max" ? 8 : 2) * 86400;
    if (best < 0 || ctx.postSec - Date.parse(list[best][0]) / 1000 > gapLimit) {
      return cant(c, "CoinGecko has no holder snapshot close enough to the time of the post.", [], null, "none");
    }
    const [ts, n] = list[best];
    const src: Source = { ref: e.id, path: `data.attributes.token_holders_list[${best}][1]`, value: n };
    const { verdict, accepted } = compare(c, n);
    return result(c, verdict, "at_post_time", n,
      `${verdict === "true" ? "Matches" : "Does not match"}: CoinGecko counted ${count(n)} holders on ${ts.slice(0, 10)}, the last snapshot before the post. The post says ${stated(c, count)}.`,
      [src], { accepted, dataTime: ts });
  }
  const r = read(ctx.ledger, "info", "data.attributes.holders.count");
  const n = toNumber(r?.value);
  if (!r || n === null) return cant(c, "CoinGecko does not report a holder count for this token.");
  return liveOnly(ctx, c, n, [r.source], count, "the holder count");
}

/** Price candle for the hour of the post (or the latest hour). */
function priceAtRef(ctx: Ctx) {
  const h = candles(ctx.ledger, "ohlcv_hour");
  if (!h) return null;
  const [ts, , high, low, close] = h.list[0];
  if (ctx.postSec && ctx.postSec - ts > 3 * 3600) return null; // no trade near the post
  return { ts, high, low, close, sources: [candleSource(h.entry, 0, 4), candleSource(h.entry, 0, 2), candleSource(h.entry, 0, 3)] };
}

function price(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  if (!ctx.postSec) {
    const r = read(ctx.ledger, "token", "data.attributes.price_usd");
    const n = toNumber(r?.value);
    if (!r || n === null) return cant(c, "CoinGecko has no price for this token.");
    return liveOnly(ctx, c, n, [r.source], usd, "the price");
  }
  const p = priceAtRef(ctx);
  if (!p) return cant(c, "CoinGecko has no trades for this token in the hours around the post.");
  const { verdict, accepted } = compare(c, p.close, [p.low, p.high]);
  return result(c, verdict, "at_post_time", p.close,
    `${verdict === "true" ? "Matches" : "Does not match"}: in the hour of the post (${when(p.ts)}) the price ranged ${usd(p.low)} to ${usd(p.high)}. The post says ${stated(c, usd)}.`,
    p.sources, { accepted, dataTime: new Date(p.ts * 1000).toISOString() });
}

/** The last coin-wide point at or before the post from /coins/{id}/market_chart/range. */
function coinPoint(ctx: Ctx, series: "market_caps" | "total_volumes"): { ts: number; value: number; source: Source } | null {
  const e = api(ctx.ledger, "coin_chart");
  if (!e || !ctx.postSec) return null;
  const list = resolvePath(e.response, series) as [number, number][] | undefined;
  if (!list?.length) return null;
  let best = -1;
  list.forEach(([ms], i) => {
    if (ms / 1000 <= ctx.postSec! && (best < 0 || ms > list[best][0])) best = i;
  });
  if (best < 0 || ctx.postSec - list[best][0] / 1000 > 2 * 3600 || !list[best][1]) return null;
  return { ts: list[best][0] / 1000, value: list[best][1], source: { ref: e.id, path: `${series}[${best}][1]`, value: list[best][1] } };
}

function capLike(ctx: Ctx, c: ExtractedClaim, which: "market_cap_usd" | "fdv_usd"): ClaimResult {
  if (which === "market_cap_usd" && ctx.postSec) {
    const p = coinPoint(ctx, "market_caps");
    if (p) {
      const { verdict, accepted } = compare(c, p.value);
      return result(c, verdict, "at_post_time", p.value,
        `${verdict === "true" ? "Matches" : "Does not match"}: CoinGecko put the market cap at ${usd(p.value)} at ${when(p.ts)}, just before the post. The post says ${stated(c, usd)}.`,
        [p.source], { accepted, dataTime: new Date(p.ts * 1000).toISOString() });
    }
  }
  const priceNow = read(ctx.ledger, "token", "data.attributes.price_usd");
  const fdvNow = read(ctx.ledger, "token", "data.attributes.fdv_usd");
  const mcNow = read(ctx.ledger, "token", "data.attributes.market_cap_usd");
  const useFdv = which === "fdv_usd" || toNumber(mcNow?.value) === null;
  const base = useFdv ? fdvNow : mcNow;
  const baseN = toNumber(base?.value);
  const label = which === "fdv_usd" ? "fully diluted value" : useFdv ? "market cap (CoinGecko has no verified market cap here, so this uses fully diluted value: price times total supply)" : "market cap";
  if (!base || baseN === null) return cant(c, `CoinGecko has no ${which === "fdv_usd" ? "fully diluted value" : "market cap"} for this token.`);

  if (!ctx.postSec) return liveOnly(ctx, c, baseN, [base.source], usd, `the ${label}`);

  const pNow = toNumber(priceNow?.value);
  const p = priceAtRef(ctx);
  if (!p || !pNow) return cant(c, "CoinGecko has no trades for this token in the hours around the post.");
  // Value at the post = price at the post x the same token supply as today.
  const supply = baseN / pNow;
  const atPost = p.close * supply;
  const { verdict, accepted } = compare(c, atPost, [p.low * supply, p.high * supply]);
  return result(c, verdict, "at_post_time", atPost,
    `${verdict === "true" ? "Matches" : "Does not match"}: at the time of the post the ${label} was about ${usd(atPost)} (between ${usd(p.low * supply)} and ${usd(p.high * supply)} that hour; price at the post times today's supply). The post says ${stated(c, usd)}.`,
    [...p.sources, base.source, priceNow!.source], { accepted, dataTime: new Date(p.ts * 1000).toISOString() });
}

function volume(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  const coin = coinPoint(ctx, "total_volumes");
  if (coin) {
    const { verdict, accepted } = compare(c, coin.value);
    return result(c, verdict, "at_post_time", coin.value,
      `${verdict === "true" ? "Matches" : "Does not match"}: CoinGecko put the 24-hour volume across all markets at ${usd(coin.value)} at ${when(coin.ts)}, just before the post. The post says ${stated(c, usd)}.`,
      [coin.source], { accepted, dataTime: new Date(coin.ts * 1000).toISOString() });
  }
  if (!ctx.postSec || ctx.nowSec - ctx.postSec <= RECENT_SECONDS) {
    const r = read(ctx.ledger, "token", "data.attributes.volume_usd.h24");
    const n = toNumber(r?.value);
    if (!r || n === null) return cant(c, "CoinGecko has no 24-hour volume for this token.");
    return liveOnly(ctx, c, n, [r.source], usd, "the 24-hour trading volume across all pools");
  }
  const h = candles(ctx.ledger, "ohlcv_hour");
  if (!h || h.list.length < 25) return cant(c, "CoinGecko has too little hourly history before the post to add up a day's volume.");
  // The 24 full hours before the hour of the post.
  const day = h.list.slice(1, 25);
  const total = day.reduce((s, k) => s + k[5], 0);
  const sources = day.map((_, i) => candleSource(h.entry, i + 1, 5));
  const { verdict, accepted } = compare(c, total);
  if (verdict === "false" && (c.value ?? 0) > total) {
    // Hourly history covers the most liquid pool only, so a bigger figure could include other pools.
    return result(c, "cant_check", "at_post_time", total,
      `The most liquid pool traded ${usd(total)} in the 24 hours before the post. CoinGecko's hourly history covers that pool only, so the post's ${stated(c, usd)} may include other pools and can't be ruled out.`,
      sources, { accepted });
  }
  return result(c, verdict, "at_post_time", total,
    `${verdict === "true" ? "Matches" : "Does not match"}: ${usd(total)} traded in the most liquid pool in the 24 hours before the post. The post says ${stated(c, usd)}.`,
    sources, { accepted });
}

function priceChange(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  const w = c.windowHours;
  if (!w) return cant(c, "The post doesn't say over what time, so the change can't be checked.");
  const h = candles(ctx.ledger, "ohlcv_hour");
  if (!h) return cant(c, "CoinGecko has no recent price history for this token.");
  const endClose = h.list[0][4];
  const end = candleSource(h.entry, 0, 4);
  let startClose: number | undefined;
  let start: Source | undefined;
  if (w <= 24) {
    if (h.list.length > w) {
      startClose = h.list[w][4];
      start = candleSource(h.entry, w, 4);
    }
  } else {
    const d = candles(ctx.ledger, "ohlcv_day");
    if (d && d.list.length > 7) {
      startClose = d.list[7][4];
      start = candleSource(d.entry, 7, 4);
    }
  }
  if (startClose === undefined || !start || startClose <= 0) return cant(c, "CoinGecko has too little price history for that period.");
  const change = (endClose / startClose - 1) * 100;
  const { verdict, accepted } = compare(c, change);
  const period = w === 1 ? "hour" : w === 24 ? "24 hours" : "seven days";
  const at = ctx.postSec ? "before the post" : "to now";
  return result(c, verdict, ctx.postSec ? "at_post_time" : "live", change,
    `${verdict === "true" ? "Matches" : "Does not match"}: the price moved ${change >= 0 ? "+" : ""}${change.toFixed(1)}% over the ${period} ${at} (${usd(startClose)} to ${usd(endClose)}). The post says ${stated(c, (n) => `+${n.toFixed(0)}%`)}.`,
    [start, end], { accepted });
}

function liquidity(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  const e = api(ctx.ledger, "pools");
  const pools = e ? (resolvePath(e.response, "data") as unknown[] | undefined) : undefined;
  if (!e || !pools?.length) return cant(c, "CoinGecko lists no pools for this token.");
  const sources: Source[] = [];
  let total = 0;
  pools.forEach((_, i) => {
    const path = `data[${i}].attributes.reserve_in_usd`;
    const n = toNumber(resolvePath(e.response, path));
    if (n !== null) {
      total += n;
      sources.push({ ref: e.id, path, value: n });
    }
  });
  // CoinGecko also reports total_reserve_in_usd for the token. The two can differ, so the larger
  // one is used: a poster is never marked wrong because we picked the smaller measure.
  const tr = read(ctx.ledger, "token", "data.attributes.total_reserve_in_usd");
  const trN = toNumber(tr?.value);
  if (tr && trN !== null && trN > total) {
    return liveOnly(ctx, c, trN, [{ ...tr.source, value: trN }], usd, "the token's total liquidity (CoinGecko's total_reserve_in_usd)");
  }
  return liveOnly(ctx, c, total, sources, usd, `liquidity across the token's ${pools.length} largest pools`);
}

function lpLocked(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  const r = read(ctx.ledger, "top_pool", "data.attributes.locked_liquidity_percentage");
  const n = toNumber(r?.value);
  if (!r || n === null) return cant(c, "CoinGecko doesn't report how much of this token's main pool is locked or burned.", r ? [r.source] : []);
  return liveOnly(ctx, c, n, [r.source], pct, "the locked or burned share of the main pool's liquidity");
}

function share(ctx: Ctx, c: ExtractedClaim, path: string, what: string): ClaimResult {
  const r = read(ctx.ledger, "info", path);
  const n = toNumber(r?.value);
  if (!r || n === null) return cant(c, `CoinGecko doesn't report ${what} for this token.`);
  return liveOnly(ctx, c, n, [r.source], pct, what);
}

function onCoinGecko(ctx: Ctx, c: ExtractedClaim): ClaimResult {
  const r = read(ctx.ledger, "token", "data.attributes.coingecko_coin_id");
  if (!r) return cant(c, "CoinGecko's token data could not be read.");
  const listed = typeof r.value === "string" && r.value.length > 0;
  const age = ctx.postSec ? ctx.nowSec - ctx.postSec : 0;
  if (listed && ctx.postSec && age > RECENT_SECONDS) {
    return cant(c, `It is listed on CoinGecko today (id "${r.value}"), but the listing date isn't available, so it may have been listed after the post.`, [r.source], String(r.value), "live");
  }
  if (!listed && ctx.postSec && age > RECENT_SECONDS) {
    return cant(c, "It is not listed on CoinGecko today. It may have been listed and removed since the post.", [r.source], "not listed", "live");
  }
  return result(c, listed ? "true" : "false", "live", listed ? String(r.value) : "not listed",
    listed ? `Listed on CoinGecko as "${r.value}".` : "Not listed on CoinGecko (it only appears in CoinGecko's on-chain DEX data).", [r.source]);
}

// ---------- entry point ----------

export function judgeClaims(ledger: Ledger, claims: ExtractedClaim[], postedAt: string | null, now = new Date()): ClaimResult[] {
  const ctx: Ctx = { ledger, postSec: postedAt ? Math.floor(Date.parse(postedAt) / 1000) : null, nowSec: Math.floor(now.getTime() / 1000) };
  return claims.map((c) => {
    switch (c.kind) {
      case "holders": return holders(ctx, c);
      case "top10_pct": return share(ctx, c, "data.attributes.holders.distribution_percentage.top_10", "the top ten holders' share of supply");
      case "dev_holding_pct": return share(ctx, c, "data.attributes.developer_holding_percentage", "the developer wallet's share of supply");
      case "mint_renounced": return authority(ctx, c, "mint_authority", "mint authority");
      case "freeze_revoked": return authority(ctx, c, "freeze_authority", "freeze authority");
      case "authorities_renounced": {
        const m = authority(ctx, c, "mint_authority", "mint authority");
        const f = authority(ctx, c, "freeze_authority", "freeze authority");
        const sources = [...m.sources, ...f.sources];
        const note = " (We read \"renounced\" as both the mint and freeze authority being revoked.)";
        if (m.verdict === "false" || f.verdict === "false") return { ...(m.verdict === "false" ? m : f), sources, reason: (m.verdict === "false" ? m : f).reason + note };
        if (m.verdict === "cant_check" || f.verdict === "cant_check") return { ...(m.verdict === "cant_check" ? m : f), sources, reason: (m.verdict === "cant_check" ? m : f).reason + note };
        return { ...m, sources, reason: "Both the mint authority and the freeze authority are revoked." + note };
      }
      case "liquidity_usd": return liquidity(ctx, c);
      case "lp_locked_pct": return lpLocked(ctx, c);
      case "market_cap_usd": return capLike(ctx, c, "market_cap_usd");
      case "fdv_usd": return capLike(ctx, c, "fdv_usd");
      case "price_usd": return price(ctx, c);
      case "price_change_pct": return priceChange(ctx, c);
      case "volume_24h_usd": return volume(ctx, c);
      case "on_coingecko": return onCoinGecko(ctx, c);
      case "unsupported":
      default:
        return cant(c, `No public data source covers ${c.topic ?? "this"}, so it can't be checked here.`);
    }
  });
}

export function countVerdicts(results: ClaimResult[]): Record<Verdict, number> {
  const out: Record<Verdict, number> = { true: 0, false: 0, cant_check: 0 };
  for (const r of results) out[r.verdict]++;
  return out;
}
