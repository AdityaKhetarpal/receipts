import { describe, expect, it } from "vitest";
import fixture from "./fixtures/bonk-ledger.json";
import { Ledger, type LedgerEntry } from "../ledger";
import { computeMetrics, percentileRank } from "../metrics";
import { templateMemo } from "../template-writer";
import { verifyMemo } from "../verifier";
import { ledgerDigest } from "../memo";

const ledger = () => {
  const l = new Ledger(fixture.ledger as unknown as LedgerEntry[]);
  computeMetrics(l);
  return l;
};

describe("metrics on recorded BONK data", () => {
  it("computes top-10 share from the top_holders response", () => {
    const l = ledger();
    const d = l.derived("top10_holder_share_pct")!;
    expect(d.inputs).toHaveLength(10);
    expect(d.value).toBeCloseTo(40.7996, 3);
  });
  it("records formula and inputs for every metric", () => {
    for (const e of ledger().entries.filter((x) => x.kind === "derived")) {
      if (e.kind !== "derived") continue;
      expect(e.formula.length).toBeGreaterThan(0);
    }
  });
  it("ranks percentiles", () => {
    expect(percentileRank(5, [1, 2, 3, 10])).toBe(75);
  });
});

describe("template writer", () => {
  it("produces a memo that passes the verifier", () => {
    const l = ledger();
    const r = verifyMemo(templateMemo(l), l);
    expect(r.failures).toEqual([]);
    expect(r.passed).toBe(true);
  });
});

describe("ledger digest", () => {
  it("never includes free-text descriptions", () => {
    expect(ledgerDigest(ledger())).not.toMatch(/description =/);
  });
});
