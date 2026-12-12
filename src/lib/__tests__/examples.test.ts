import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLES, SAVED_EXAMPLES } from "../examples";
import { Ledger } from "../ledger";
import type { ReceiptBundle } from "../run";
import { verifyMemo } from "../verifier";
import { sixAnswers } from "../../components/answers";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const file = (slug: string) => path.join(__dirname, "../../../public/examples", `${slug}.json`);

describe("example tokens", () => {
  it("has unique slugs, labels and addresses", () => {
    for (const key of ["slug", "label", "address"] as const) {
      const values = EXAMPLES.map((e) => e[key]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it("uses valid Solana mint addresses and URL-safe slugs", () => {
    for (const e of EXAMPLES) {
      expect(e.address).toMatch(BASE58);
      expect(e.slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("includes the majors and tokenized stocks", () => {
    expect(EXAMPLES.map((e) => e.label)).toEqual(expect.arrayContaining(["SOL", "BTC", "ETH", "TSLA", "NVDA"]));
  });

  it("marks an example saved exactly when its receipt file exists", () => {
    for (const e of EXAMPLES) expect(existsSync(file(e.slug)), e.slug).toBe(e.saved);
  });

  it.each(SAVED_EXAMPLES.map((e) => [e.slug, e] as const))("saved receipt %s is for its token and still verifies", (_slug, e) => {
    const bundle: ReceiptBundle = JSON.parse(readFileSync(file(e.slug), "utf8"));
    expect(bundle.address).toBe(e.address);
    expect(bundle.status).toBe("verified");
    expect(verifyMemo(bundle.memo, new Ledger(bundle.ledger)).passed).toBe(true);
  });

  it.each(SAVED_EXAMPLES.map((e) => [e.slug, e] as const))("saved example %s shows the logo CoinGecko gave for it", (_slug, e) => {
    const bundle: ReceiptBundle = JSON.parse(readFileSync(file(e.slug), "utf8"));
    const token = new Ledger(bundle.ledger).byRole("token")?.response as { data?: { attributes?: { image_url?: string } } };
    expect(e.logo).toMatch(/^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//);
    expect(e.logo).toBe(token?.data?.attributes?.image_url);
  });
});

describe("six answers on every saved example", () => {
  for (const ex of SAVED_EXAMPLES) {
    it(`${ex.slug}: mint and freeze answers read the token info, wherever it sits in the log`, () => {
      const b = JSON.parse(readFileSync(file(ex.slug), "utf8")) as ReceiptBundle;
      const ledger = new Ledger(b.ledger);
      const answers = sixAnswers(b.memo, ledger, verifyMemo(b.memo, ledger));
      for (const key of ["mint", "freeze"]) {
        const a = answers.find((x) => x.key === key)!;
        const claim = b.memo.claims.find((c) => c.source.path === `data.attributes.${key}_authority`);
        // When the memo has the figure, the answer must use it (and so be covered by the check).
        if (claim) { expect(a.claimId, `${ex.slug} ${key}`).toBe(claim.id); expect(a.answer).not.toMatch(/Unknown/); }
        else expect(a.answer, `${ex.slug} ${key}`).toMatch(/Unknown/);
      }
    });
  }
});
