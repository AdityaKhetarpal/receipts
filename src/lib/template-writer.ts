// No-LLM memo writer. Deterministic rules turn the ledger into the same
// structured memo the model writes, so the app runs end to end with only a
// CoinGecko key (MEMO_WRITER=template). Its output goes through the same verifier.

import { Ledger, resolvePath, toNumber } from "./ledger";
import type { Claim, Memo, Section } from "./memo-schema";

export function templateMemo(ledger: Ledger): Memo {
  const claims: Claim[] = [];
  const add = (text: string, unit: Claim["unit"], ref: string, path = ""): string | null => {
    const e = ledger.get(ref);
    if (!e) return null;
    let raw: unknown;
    if (e.kind === "derived") raw = e.value;
    else raw = e.status === 200 ? resolvePath(e.response, path) : undefined;
    if (raw === null || raw === undefined || typeof raw === "object") return null;
    const value = unit === "text" ? String(raw) : toNumber(raw);
    if (value === null) return null;
    const id = `c${claims.length + 1}`;
    claims.push({ id, text, value, unit, source: { ref, path } });
    return `{{${id}}}`;
  };
  const token = ledger.byRole("token")?.id ?? "";
  const info = ledger.byRole("info")?.id ?? "";
  const d = (n: string) => `D:${n}`;
  const num = (n: string) => ledger.derived(n)?.value ?? null;
  const text = (path: string) => {
    const e = ledger.byRole("info");
    return e?.status === 200 ? String(resolvePath(e.response, path) ?? "") : "";
  };

  const sections: Section[] = [];
  const say = (key: Section["key"], parts: (string | false | null)[]) =>
    sections.push({ key, prose: parts.filter(Boolean).join(" ") || "Data for this section is unavailable from CoinGecko." });

  // Snapshot
  const price = add("Price", "usd", token, "data.attributes.price_usd");
  const mcapPath = toNumber(resolvePath(ledger.api(token)?.response, "data.attributes.market_cap_usd")) ? "market_cap_usd" : "fdv_usd";
  const cap = add(mcapPath === "market_cap_usd" ? "Market cap" : "FDV", "usd", token, `data.attributes.${mcapPath}`);
  const vol = add("24h volume", "usd", token, "data.attributes.volume_usd.h24");
  const c7 = add("Seven-day price change", "pct", d("price_change_7d_pct"));
  const c30 = add("Thirty-day price change", "pct", d("price_change_30d_pct"));
  say("snapshot", [
    price && `The token trades at ${price}.`,
    cap && `Its ${mcapPath === "market_cap_usd" ? "market cap" : "fully diluted valuation"} is ${cap}${vol ? `, with ${vol} traded in the last day` : ""}.`,
    (c7 || c30) && `Price moved ${[c7 && `${c7} over seven days`, c30 && `${c30} over thirty days`].filter(Boolean).join(" and ")}.`,
  ]);

  // Liquidity
  const reserve = add("Total DEX liquidity", "usd", token, "data.attributes.total_reserve_in_usd");
  const lr = add("Liquidity to market cap", "ratio", d("liquidity_to_mcap_ratio"));
  const top = add("Largest pool's share of liquidity", "pct", d("largest_pool_liquidity_share_pct"));
  const turn = add("24h volume to liquidity", "ratio", d("volume_to_liquidity_24h"));
  say("liquidity", [
    reserve && `Liquidity across DEX pools totals ${reserve}${lr ? `, a liquidity-to-cap ratio of ${lr}` : ""}.`,
    top && `The largest pool holds ${top} of that liquidity.`,
    turn && `Daily volume is ${turn} times liquidity.`,
  ]);

  // Holder concentration
  const t10 = add("Top-10 holder share", "pct", d("top10_holder_share_pct"));
  const hc = add("Holder count", "count", info, "data.attributes.holders.count");
  const hch = add("Holder count change over 30 days", "pct", d("holder_count_change_pct"));
  say("holder_concentration", [
    t10 && `The ten largest wallets hold ${t10} of supply.`,
    hc && `CoinGecko counts ${hc} holders${hch ? `, a change of ${hch} over the past month` : ""}.`,
    "Large holders can include exchanges, pools and team wallets, which this memo does not label.",
  ]);

  // Security flags
  const mint = add("Mint authority", "text", info, "data.attributes.mint_authority");
  const freeze = add("Freeze authority", "text", info, "data.attributes.freeze_authority");
  const honey = add("Honeypot flag", "text", info, "data.attributes.is_honeypot");
  say("security_flags", [
    mint && `Mint authority present: ${mint}.`,
    freeze && `Freeze authority present: ${freeze}.`,
    honey && `CoinGecko's honeypot flag reads ${honey}.`,
  ]);

  // Compared with similar tokens
  const n = add("Similar tokens compared", "count", d("comparables_count"));
  const pLr = add("Liquidity-to-cap rank among similar tokens", "percentile", d("percentile_liquidity_to_mcap_vs_comparables"));
  const med = add("Similar tokens' median liquidity-to-cap", "ratio", d("comparables_median_liquidity_to_mcap"));
  const pVol = add("24h volume rank among similar tokens", "percentile", d("percentile_volume_24h_vs_comparables"));
  say("versus_comparables", n ? [
    `Against ${n} same-category Solana tokens,`,
    pLr ? `its liquidity-to-cap ratio sits at the ${pLr} mark${med ? ` (similar tokens' median ${med})` : ""},` : "liquidity could not be ranked,",
    pVol ? `and its daily volume at the ${pVol} mark.` : "and volume could not be ranked.",
  ] : [(() => {
    const cats = resolvePath(ledger.byRole("info")?.response, "data.attributes.gt_category_ids");
    return Array.isArray(cats) && cats.length === 0
      ? "CoinGecko gives this token no category, so there is no fair peer group to compare it with."
      : "CoinGecko lists too few same-category Solana tokens with real liquidity to compare against.";
  })()]);

  // Risks and verdict: plain rules over the same figures.
  const flags: string[] = [];
  if (text("data.attributes.mint_authority") && text("data.attributes.mint_authority") !== "no") flags.push("mint authority is not revoked, so supply can grow");
  if (text("data.attributes.freeze_authority") && text("data.attributes.freeze_authority") !== "no") flags.push("freeze authority is not revoked, so holders can be frozen");
  if ((num("top10_holder_share_pct") ?? 0) > 50) flags.push("the top ten wallets control more than half of supply");
  const lrv = num("liquidity_to_mcap_ratio");
  if (lrv !== null && lrv < 0.01) flags.push("liquidity is thin relative to market cap, so large exits move price hard");
  if ((num("largest_pool_liquidity_share_pct") ?? 0) > 80) flags.push("liquidity is concentrated in a single pool");
  if ((num("price_change_30d_pct") ?? 0) < -50) flags.push("the price has more than halved over the month");
  say("risks", flags.length ? [`Main risks: ${flags.join("; ")}.`] : ["None of the rule-based red flags (authorities, concentration, thin liquidity, drawdown) triggered."]);

  const core = [price, reserve, t10, mint].filter(Boolean).length;
  const rating: Memo["verdict"]["rating"] = core < 3 ? "insufficient_data" : flags.length === 0 ? "lower_risk" : flags.length <= 2 ? "moderate_risk" : "higher_risk";
  const confidence: Memo["verdict"]["confidence"] = core < 3 ? "low" : n ? "high" : "medium";
  const label = { lower_risk: "lower risk", moderate_risk: "moderate risk", higher_risk: "higher risk", insufficient_data: "not enough data to judge" }[rating];
  say("verdict", [`Rule-based verdict: ${label}, with ${confidence} confidence, from the red flags above.`, "This is a screening aid, not financial advice."]);

  return {
    claims,
    sections,
    verdict: {
      rating,
      confidence,
      confidence_reason: core < 3 ? "Core data such as price, liquidity, holders or security flags is missing." : n ? "All core data and a peer group were available." : "Core data was available but there was no peer group to compare against.",
    },
  };
}
