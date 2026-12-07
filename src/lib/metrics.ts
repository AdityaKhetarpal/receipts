// Step 2 of a run: every number that needs arithmetic is computed here,
// in plain code, never by the LLM. Each metric records its formula and the
// exact ledger entries and JSON paths it read, so anyone can recompute it.

import { Ledger, resolvePath, toNumber, type ApiEntry, type DerivedInput, type Unit } from "./ledger";

type Read = DerivedInput & { num: number | null };

function read(e: ApiEntry | undefined, path: string): Read {
  if (!e || e.status !== 200) return { ref: e?.id ?? "missing", path, value: null, num: null };
  const raw = resolvePath(e.response, path);
  const value = typeof raw === "number" || typeof raw === "string" ? raw : null;
  return { ref: e.id, path, value, num: toNumber(raw) };
}

function add(
  ledger: Ledger,
  name: string,
  unit: Unit,
  description: string,
  formula: string,
  inputs: Read[],
  compute: (nums: number[]) => number | null,
  note?: string,
) {
  const nums = inputs.map((i) => i.num);
  let value: number | null = null;
  let why = note;
  if (nums.some((n) => n === null)) {
    why = `Not computed: missing input(s) ${inputs.filter((i) => i.num === null).map((i) => `${i.ref}:${i.path}`).join(", ")}`;
  } else {
    const v = compute(nums as number[]);
    value = v !== null && Number.isFinite(v) ? v : null;
    if (value === null) why = "Not computed: division by zero or invalid result";
  }
  return ledger.addDerived({
    name,
    unit,
    description,
    formula,
    inputs: inputs.map(({ ref, path, value }) => ({ ref, path, value })),
    value,
    ...(why ? { note: why } : {}),
  });
}

/** Percent of `values` strictly below `x` (0 to 100). */
export function percentileRank(x: number, values: number[]): number {
  if (values.length === 0) return NaN;
  return (values.filter((v) => v < x).length / values.length) * 100;
}

export function computeMetrics(ledger: Ledger) {
  const token = ledger.byRole("token");
  const holders = ledger.byRole("top_holders");
  const pools = ledger.byRole("pools");
  const ohlcv = ledger.byRole("ohlcv_day");
  const hchart = ledger.byRole("holders_chart");
  const comps = ledger.byRole("comparables");

  // --- Holder concentration ---
  const top10 = Array.from({ length: 10 }, (_, i) => read(holders, `data.attributes.holders[${i}].percentage`));
  add(ledger, "top10_holder_share_pct", "pct",
    "Share of supply held by the 10 largest holder wallets",
    "sum(top_holders.holders[0..9].percentage)", top10,
    (n) => n.reduce((a, b) => a + b, 0));

  const hc = (resolvePath(hchart?.response, "data.attributes.token_holders_list") as unknown[] | undefined) ?? [];
  if (hc.length >= 2) {
    const first = read(hchart, "data.attributes.token_holders_list[0][1]");
    const last = read(hchart, `data.attributes.token_holders_list[${hc.length - 1}][1]`);
    add(ledger, "holder_count_change_pct", "pct",
      "Change in holder count across the holders chart window (up to 30 days)",
      "(last_holder_count / first_holder_count - 1) * 100", [first, last],
      ([a, b]) => (a === 0 ? null : (b / a - 1) * 100));
  }

  // --- Liquidity ---
  const reserve = read(token, "data.attributes.total_reserve_in_usd");
  const mcap = read(token, "data.attributes.market_cap_usd");
  const fdv = read(token, "data.attributes.fdv_usd");
  const useMcap = mcap.num !== null && mcap.num > 0;
  add(ledger, "liquidity_to_mcap_ratio", "ratio",
    `Total DEX liquidity divided by ${useMcap ? "market cap" : "FDV (market cap unavailable)"}`,
    `total_reserve_in_usd / ${useMcap ? "market_cap_usd" : "fdv_usd"}`,
    [reserve, useMcap ? mcap : fdv],
    ([r, m]) => (m === 0 ? null : r / m),
    useMcap ? undefined : "CoinGecko returned no verified market cap, so FDV is used as the denominator.");

  const vol = read(token, "data.attributes.volume_usd.h24");
  add(ledger, "volume_to_liquidity_24h", "ratio",
    "24h trading volume divided by total DEX liquidity (turnover)",
    "volume_usd.h24 / total_reserve_in_usd", [vol, reserve],
    ([v, r]) => (r === 0 ? null : v / r));

  const poolList = (resolvePath(pools?.response, "data") as unknown[] | undefined) ?? [];
  if (poolList.length > 0) {
    const reserves = poolList.map((_, i) => read(pools, `data[${i}].attributes.reserve_in_usd`)).filter((r) => r.num !== null);
    add(ledger, "largest_pool_liquidity_share_pct", "pct",
      `Largest pool's share of liquidity across the ${reserves.length} pools returned`,
      "max(pools[i].reserve_in_usd) / sum(pools[i].reserve_in_usd) * 100", reserves,
      (n) => { const s = n.reduce((a, b) => a + b, 0); return s === 0 ? null : (Math.max(...n) / s) * 100; });
    add(ledger, "pools_returned_count", "count",
      "Number of pools returned by the top-pools endpoint (page 1, max 20)",
      "count(pools.data)", [], () => poolList.length);
  }

  // --- Price change from daily candles (newest first) ---
  // ohlcv_list rows are [timestamp, open, high, low, close, volume].
  const close0 = read(ohlcv, "data.attributes.ohlcv_list[0][4]");
  for (const days of [7, 30]) {
    const past = read(ohlcv, `data.attributes.ohlcv_list[${days}][4]`);
    add(ledger, `price_change_${days}d_pct`, "pct",
      `Price change over ${days} days, using daily closes from the most liquid pool`,
      `(ohlcv_list[0].close / ohlcv_list[${days}].close - 1) * 100`, [close0, past],
      ([now, then]) => (then === 0 ? null : (now / then - 1) * 100));
  }

  // --- Versus comparables ---
  // Peers with under $10k of liquidity are dust pools and would distort the ranking.
  const MIN_PEER_LIQUIDITY_USD = 10_000;
  const allPeers = (resolvePath(comps?.response, "data") as unknown[] | undefined) ?? [];
  const peers = allPeers
    .map((_, i) => i)
    .filter((i) => (read(comps, `data[${i}].attributes.total_reserve_in_usd`).num ?? 0) >= MIN_PEER_LIQUIDITY_USD);
  if (peers.length >= 3) {
    add(ledger, "comparables_count", "count",
      `Number of same-category Solana tokens used as comparables (liquidity at least $${MIN_PEER_LIQUIDITY_USD.toLocaleString("en-US")})`,
      `count(comparables.data where total_reserve_in_usd >= ${MIN_PEER_LIQUIDITY_USD})`,
      peers.map((i) => read(comps, `data[${i}].attributes.total_reserve_in_usd`)), () => peers.length);

    const metricsToRank: { name: string; label: string; self: Read[]; peer: (i: number) => Read[]; f: (n: number[]) => number | null }[] = [
      { name: "liquidity_to_mcap", label: "liquidity-to-market-cap",
        self: [reserve, useMcap ? mcap : fdv],
        peer: (i) => { const m = read(comps, `data[${i}].attributes.market_cap_usd`); return [read(comps, `data[${i}].attributes.total_reserve_in_usd`), m.num ? m : read(comps, `data[${i}].attributes.fdv_usd`)]; },
        f: ([r, m]) => (m ? r / m : null) },
      { name: "volume_24h", label: "24h volume", self: [vol], peer: (i) => [read(comps, `data[${i}].attributes.volume_usd.h24`)], f: ([v]) => v },
      { name: "fdv", label: "FDV", self: [fdv], peer: (i) => [read(comps, `data[${i}].attributes.fdv_usd`)], f: ([v]) => v },
    ];

    for (const m of metricsToRank) {
      const peerInputs = peers.map((i) => m.peer(i)).filter((ins) => ins.every((x) => x.num !== null));
      const peerVals = peerInputs
        .map((ins) => m.f(ins.map((x) => x.num as number)))
        .filter((x): x is number => x !== null && Number.isFinite(x));
      add(ledger, `percentile_${m.name}_vs_comparables`, "percentile",
        `Percentile rank of this token's ${m.label} among ${peerVals.length} same-category comparables (0 = lowest, 100 = highest)`,
        `percent of comparables whose ${m.label} is below this token's`,
        [...m.self, ...peerInputs.flat()],
        () => { const self = m.f(m.self.map((x) => x.num as number)); return self === null || peerVals.length < 3 ? null : percentileRank(self, peerVals); });
      if (m.name === "liquidity_to_mcap" && peerVals.length >= 3) {
        const sorted = [...peerVals].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        add(ledger, "comparables_median_liquidity_to_mcap", "ratio",
          "Median liquidity-to-market-cap ratio across comparables (FDV used where market cap is missing)",
          "median(comparable reserve / (market_cap_usd or fdv_usd))", peerInputs.flat(), () => median);
      }
    }
  }
}
