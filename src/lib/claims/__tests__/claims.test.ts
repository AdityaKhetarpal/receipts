// Tests for "Check a claim". The posts below are written for the tests (not real posts),
// and the ledgers are built by hand so every expected verdict can be worked out on paper.
import { describe, expect, it } from "vitest";
import { Ledger } from "../../ledger";
import { extractWithRules, halfUnit, parseNumber } from "../extract-rules";
import { guard } from "../extract-llm";
import { compare, judgeClaims } from "../judge";
import { mintsInText, postHash, postIdFromUrl, timeFromPostId } from "../post";
import { guardGiven, resolvePost } from "../run";
import type { ExtractedClaim } from "../types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("reading the post", () => {
  it("gets the post time from an X post id (snowflake)", () => {
    // id 1800000000000000000 -> (id >> 22) + 1288834974657 ms
    const expected = new Date(Number((BigInt("1800000000000000000") >> BigInt(22)) + BigInt(1288834974657))).toISOString();
    expect(timeFromPostId("1800000000000000000")).toBe(expected);
    expect(expected.startsWith("2024-06-10")).toBe(true);
  });
  it("reads ids from x.com and twitter.com links only", () => {
    expect(postIdFromUrl("https://x.com/someone/status/1800000000000000000?s=20")).toBe("1800000000000000000");
    expect(postIdFromUrl("https://twitter.com/someone/status/1800000000000000000")).toBe("1800000000000000000");
    expect(postIdFromUrl("https://example.com/someone/status/1800000000000000000")).toBeNull();
  });
  it("finds the token address in the post", () => {
    expect(mintsInText(`CA: ${BONK} 🚀`)).toEqual([BONK]);
    expect(mintsInText("no address here, just $BONK")).toEqual([]);
  });
  it("hashes the post the same way regardless of spacing", () => {
    expect(postHash("a  b\nc")).toBe(postHash("a b c"));
  });
  it("rejects a future post time", () => {
    const r = resolvePost({ text: "10k holders", postedAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect("error" in r).toBe(true);
  });
});

describe("numbers and rounding", () => {
  it("parses shorthand", () => {
    expect(parseNumber("$2.5M")).toBe(2_500_000);
    expect(parseNumber("10,000")).toBe(10_000);
    expect(parseNumber("10k")).toBe(10_000);
    expect(parseNumber("12")).toBe(12);
  });
  it("reads precision from the way a number is written", () => {
    expect(halfUnit("1,234")).toBe(0.5);
    expect(halfUnit("2.5M")).toBe(50_000);
    expect(halfUnit("12")).toBe(0.5);
  });
});

describe("finding claims with rules", () => {
  const post = `$TEST 10k+ holders 🚀 top 10 hold only 12%, mint revoked, freeze revoked, LP burned 🔥 $2M liquidity, MC 500k. Up 300% this week. Dev holds 0%. Doxxed team. 100x soon`;
  const claims = extractWithRules(post);
  const byKind = Object.fromEntries(claims.map((c) => [c.kind, c]));

  it("finds each kind once", () => {
    expect(claims.map((c) => c.kind)).toEqual([
      "holders", "top10_pct", "mint_renounced", "freeze_revoked", "lp_locked_pct", "liquidity_usd", "market_cap_usd", "price_change_pct", "dev_holding_pct", "unsupported",
    ]);
  });
  it("reads comparators", () => {
    expect(byKind.holders.comparator).toBe("at_least");
    expect(byKind.top10_pct.comparator).toBe("at_most");
    expect(byKind.market_cap_usd).toMatchObject({ value: 500_000, comparator: "approx" });
  });
  it("reads the time window of a price move", () => {
    expect(byKind.price_change_pct).toMatchObject({ value: 300, windowHours: 168 });
  });
  it("quotes the post word for word", () => {
    for (const c of claims) expect(post).toContain(c.quote);
  });
  it("skips predictions", () => {
    expect(claims.some((c) => c.quote.includes("100x"))).toBe(false);
  });
});

describe("guarding an LLM's claim list", () => {
  const post = "1,234 holders and $85k liquidity";
  it("drops claims whose quote is not in the post", () => {
    const out = guard(post, [
      { kind: "holders", quote: "1,234 holders", value: 1234, comparator: "approx", windowHours: null, topic: null },
      { kind: "market_cap_usd", quote: "$5M mcap", value: 5e6, comparator: "approx", windowHours: null, topic: null },
    ]);
    expect(out.map((c) => c.kind)).toEqual(["holders"]);
  });
  it("drops a number with no digits behind it in the quote", () => {
    const out = guard(post, [{ kind: "liquidity_usd", quote: "liquidity", value: 85000, comparator: "approx", windowHours: null, topic: null }]);
    expect(out).toEqual([]);
  });
});

// ---------- the judge ----------

const NOW = new Date("2026-12-08T12:00:00Z");
const nowSec = NOW.getTime() / 1000;

function ledger(opts: { mint?: string | null; holdersNow?: number; chart?: [string, number][]; hourly?: number[][]; top10?: string; pools?: number[]; locked?: number | null; mc?: string | null } = {}) {
  const l = new Ledger();
  const add = (role: string, response: unknown, params: Record<string, string | number> = {}) =>
    l.addApi({ role, endpoint: role, path: role, params, timestamp: NOW.toISOString(), status: 200, response });
  add("token", { data: { attributes: { name: "Test", symbol: "TEST", price_usd: "0.002", fdv_usd: "2000000", market_cap_usd: opts.mc === undefined ? null : opts.mc, volume_usd: { h24: "150000" }, coingecko_coin_id: null } } });
  add("info", { data: { attributes: {
    mint_authority: opts.mint === undefined ? "no" : opts.mint, freeze_authority: "no",
    holders: { count: opts.holdersNow ?? 9_600, distribution_percentage: { top_10: opts.top10 ?? "13.1" } },
    developer_holding_percentage: "0.0",
  } } });
  if (opts.chart) add("holders_chart", { data: { attributes: { token_holders_list: opts.chart } } }, { days: "30" });
  if (opts.hourly) add("ohlcv_hour", { data: { attributes: { ohlcv_list: opts.hourly } } });
  if (opts.pools) add("pools", { data: opts.pools.map((r, i) => ({ attributes: { address: `p${i}`, reserve_in_usd: String(r) } })) });
  if (opts.locked !== undefined) add("top_pool", { data: { attributes: { locked_liquidity_percentage: opts.locked } } });
  return l;
}
const claim = (c: Partial<ExtractedClaim> & Pick<ExtractedClaim, "kind">): ExtractedClaim => ({ id: "k1", quote: "q", value: null, comparator: "approx", ...c });

describe("judge: tolerance", () => {
  it("lets people round", () => {
    expect(compare(claim({ kind: "holders", value: 10_000, precision: 5_000 }), 9_200).verdict).toBe("true"); // within 15%
    expect(compare(claim({ kind: "holders", value: 10_000, precision: 5_000 }), 8_000).verdict).toBe("false");
    expect(compare(claim({ kind: "top10_pct", value: 12, precision: 0.5 }), 13.9).verdict).toBe("true"); // 2 points
    expect(compare(claim({ kind: "top10_pct", value: 12, precision: 0.5, comparator: "at_most" }), 30).verdict).toBe("false");
  });
});

describe("judge: live data (no post time)", () => {
  it("checks holders, top 10 and authorities against today's data", () => {
    const r = judgeClaims(ledger({ mint: "Abc" }), [
      claim({ kind: "holders", value: 10_000, comparator: "at_least" }),
      claim({ kind: "top10_pct", value: 12, comparator: "at_most", precision: 0.5 }),
      claim({ kind: "mint_renounced" }),
      claim({ kind: "freeze_revoked" }),
    ], null, NOW);
    expect(r.map((x) => x.verdict)).toEqual(["false", "true", "false", "true"]);
    expect(r.every((x) => x.basis === "live")).toBe(true);
    expect(r[0].sources[0]).toMatchObject({ ref: "A2", path: "data.attributes.holders.count", value: 9_600 });
  });
  it("uses FDV for market cap when CoinGecko has no verified market cap, and says so", () => {
    const [r] = judgeClaims(ledger(), [claim({ kind: "market_cap_usd", value: 2_000_000, precision: 500_000 })], null, NOW);
    expect(r.verdict).toBe("true");
    expect(r.reason).toContain("fully diluted value");
  });
});

describe("judge: at the time of the post", () => {
  const posted = new Date((nowSec - 5 * 86400) * 1000).toISOString(); // five days ago
  const postSec = nowSec - 5 * 86400;

  it("uses the last holder snapshot before the post", () => {
    const chart: [string, number][] = [
      [new Date((postSec - 86400) * 1000).toISOString(), 4_100],
      [new Date((postSec + 3600) * 1000).toISOString(), 9_000], // after the post: must not be used
    ];
    const [r] = judgeClaims(ledger({ chart }), [claim({ kind: "holders", value: 10_000, comparator: "at_least" })], posted, NOW);
    expect(r).toMatchObject({ verdict: "false", basis: "at_post_time", actual: 4_100 });
  });

  it("never says False for a live-only figure across a time gap", () => {
    const r = judgeClaims(ledger({ top10: "60", pools: [100_000], locked: 0 }), [
      claim({ kind: "top10_pct", value: 12, comparator: "at_most" }),
      claim({ kind: "liquidity_usd", value: 2_000_000 }),
      claim({ kind: "lp_locked_pct", value: 100, comparator: "at_least" }),
    ], posted, NOW);
    expect(r.map((x) => x.verdict)).toEqual(["cant_check", "cant_check", "cant_check"]);
    expect(r[0].reason).toContain("Today it is 60.0%");
  });

  it("an active mint authority today proves it was active at the post", () => {
    const [r] = judgeClaims(ledger({ mint: "Abc" }), [claim({ kind: "mint_renounced" })], posted, NOW);
    expect(r).toMatchObject({ verdict: "false", basis: "at_post_time" });
  });

  it("a revoked mint authority today can't prove the past", () => {
    const [r] = judgeClaims(ledger(), [claim({ kind: "mint_renounced" })], posted, NOW);
    expect(r.verdict).toBe("cant_check");
  });

  it("judges price and market cap in the hour of the post", () => {
    const hourStart = postSec - (postSec % 3600);
    const hourly = [[hourStart, 0.0004, 0.0005, 0.00038, 0.00045, 1000]];
    const r = judgeClaims(ledger({ hourly }), [
      claim({ kind: "market_cap_usd", value: 500_000, precision: 50_000 }), // supply = 2,000,000 / 0.002 = 1e9 -> 380k..500k
      claim({ kind: "price_usd", value: 0.002, precision: 0.0005 }),
    ], posted, NOW);
    expect(r[0]).toMatchObject({ verdict: "true", basis: "at_post_time" });
    expect(r[0].actual).toBeCloseTo(450_000, 0);
    expect(r[1].verdict).toBe("false");
  });

  it("works out a seven-day move from daily candles", () => {
    const hourStart = postSec - (postSec % 3600);
    const l = ledger({ hourly: [[hourStart, 1, 1, 1, 4, 0]] });
    l.addApi({ role: "ohlcv_day", endpoint: "d", path: "d", params: {}, timestamp: NOW.toISOString(), status: 200,
      response: { data: { attributes: { ohlcv_list: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [hourStart - i * 86400, 1, 1, 1, i === 7 ? 1 : 3, 0]) } } } });
    const [r] = judgeClaims(l, [claim({ kind: "price_change_pct", value: 300, windowHours: 168, precision: 50 })], posted, NOW);
    expect(r.verdict).toBe("true");
    expect(r.actual).toBeCloseTo(300, 5);
  });

  it("marks facts with no data source as Can't check", () => {
    const [r] = judgeClaims(ledger(), [claim({ kind: "unsupported", topic: "a security audit" })], posted, NOW);
    expect(r).toMatchObject({ verdict: "cant_check", basis: "none" });
  });
});

describe("claims sent back from the browser", () => {
  const post = "over 10k holders, up 300% this week";
  const claims = extractWithRules(post);
  it("keeps untouched claims", () => {
    expect(guardGiven(post, claims).map((c) => c.kind)).toEqual(["holders", "price_change_pct"]);
  });
  it("drops a claim whose number was changed", () => {
    const tampered = claims.map((c) => (c.kind === "holders" ? { ...c, value: 1000 } : c));
    expect(guardGiven(post, tampered).map((c) => c.kind)).toEqual(["price_change_pct"]);
  });
  it("drops a claim whose quote isn't in the post", () => {
    expect(guardGiven(post, [{ ...claims[0], quote: "over 99k holders", value: 99000 }])).toEqual([]);
  });
});
