import { describe, expect, it } from "vitest";
import { Ledger } from "../ledger";
import { checkClaim, findUnbackedNumbers, statedDecimals, verifyMemo, withinRounding } from "../verifier";
import type { Memo } from "../memo-schema";

function ledger() {
  const l = new Ledger();
  l.addApi({
    role: "info", endpoint: "/x", path: "/x", params: {}, timestamp: "2026-12-07T00:00:00Z", status: 200,
    response: { data: { attributes: { mint_authority: "no", holders: { count: 1015249 }, fdv_usd: "172918376.423005" } } },
  });
  l.addApi({ role: "broken", endpoint: "/y", path: "/y", params: {}, timestamp: "2026-12-07T00:00:00Z", status: 404, response: {} });
  l.addDerived({ name: "top10_holder_share_pct", unit: "pct", description: "", formula: "", inputs: [], value: 40.7996 });
  l.addDerived({ name: "empty", unit: "pct", description: "", formula: "", inputs: [], value: null, note: "missing" });
  return l;
}

const claim = (over: Partial<Memo["claims"][number]>) => ({
  id: "c1", text: "x", value: 40.8, unit: "pct" as const, source: { ref: "D:top10_holder_share_pct", path: "" }, ...over,
});

describe("rounding tolerance", () => {
  it("reads precision from how the figure is written", () => {
    expect(statedDecimals(40.8)).toBe(1);
    expect(statedDecimals(172900000)).toBe(-5);
    expect(statedDecimals(0.00000197)).toBe(8);
  });
  it("accepts honest rounding", () => {
    expect(withinRounding(40.8, 40.7996).ok).toBe(true);
    expect(withinRounding(172900000, 172918376.42).ok).toBe(true);
    expect(withinRounding(0.00000197, 0.000001965109675).ok).toBe(true);
  });
  it("rejects wrong or over-rounded figures", () => {
    expect(withinRounding(41.8, 40.7996).ok).toBe(false);
    expect(withinRounding(200000000, 172918376.42).ok).toBe(false); // 1 sig fig, 16% off
    expect(withinRounding(0, 0.3).ok).toBe(false);
  });
});

describe("claim checks", () => {
  const l = ledger();
  it("passes a derived metric", () => expect(checkClaim(claim({}), l).status).toBe("pass"));
  it("passes an API path", () =>
    expect(checkClaim(claim({ value: 1015249, unit: "count", source: { ref: "A1", path: "data.attributes.holders.count" } }), l).status).toBe("pass"));
  it("parses CoinGecko string numbers", () =>
    expect(checkClaim(claim({ value: 172918376, unit: "usd", source: { ref: "A1", path: "data.attributes.fdv_usd" } }), l).status).toBe("pass"));
  it("compares text values", () => {
    expect(checkClaim(claim({ value: "No", unit: "text", source: { ref: "A1", path: "data.attributes.mint_authority" } }), l).status).toBe("pass");
    expect(checkClaim(claim({ value: "yes", unit: "text", source: { ref: "A1", path: "data.attributes.mint_authority" } }), l).status).toBe("fail");
  });
  it("fails a tampered value", () => expect(checkClaim(claim({ value: 30.8 }), l).status).toBe("fail"));
  it("fails a missing ref, a bad path, a failed call, a null metric and a unit mismatch", () => {
    expect(checkClaim(claim({ source: { ref: "D:nope", path: "" } }), l).status).toBe("fail");
    expect(checkClaim(claim({ source: { ref: "A1", path: "data.attributes.nope" } }), l).status).toBe("fail");
    expect(checkClaim(claim({ source: { ref: "A2", path: "data" } }), l).status).toBe("fail");
    expect(checkClaim(claim({ source: { ref: "D:empty", path: "" } }), l).status).toBe("fail");
    expect(checkClaim(claim({ unit: "ratio" }), l).status).toBe("fail");
  });
});

describe("prose scan", () => {
  it("allows placeholders and fixed phrases", () => {
    expect(findUnbackedNumbers("The top 10 wallets hold {{c1}} and the 7-day change is {{c2}} over 24h.")).toEqual([]);
  });
  it("catches raw figures", () => {
    expect(findUnbackedNumbers("Holders own 41% and liquidity is $1.3M.")).toEqual(["41%", "$1.3M."]);
  });
});

describe("verifyMemo", () => {
  const sections = ["snapshot", "liquidity", "holder_concentration", "security_flags", "versus_comparables", "risks", "verdict"]
    .map((key) => ({ key, prose: "Nothing numeric here." })) as Memo["sections"];
  const memo: Memo = {
    claims: [claim({})],
    sections: sections.map((s) => (s.key === "holder_concentration" ? { ...s, prose: "Top 10 wallets hold {{c1}}." } : s)),
    verdict: { rating: "moderate_risk", confidence: "medium", confidence_reason: "ok" },
  };
  it("verifies a clean memo", () => expect(verifyMemo(memo, ledger()).passed).toBe(true));
  it("fails a memo with an unbacked number in prose", () => {
    const bad = { ...memo, sections: memo.sections.map((s) => (s.key === "risks" ? { ...s, prose: "Liquidity is only 0.75% of cap." } : s)) };
    const r = verifyMemo(bad, ledger());
    expect(r.passed).toBe(false);
    expect(r.proseIssues[0].kind).toBe("unbacked_number");
  });
  it("fails a memo with a missing section or unknown placeholder", () => {
    expect(verifyMemo({ ...memo, sections: memo.sections.slice(1) }, ledger()).passed).toBe(false);
    const bad = { ...memo, sections: memo.sections.map((s) => (s.key === "risks" ? { ...s, prose: "See {{c9}}." } : s)) };
    expect(verifyMemo(bad, ledger()).passed).toBe(false);
  });
});
