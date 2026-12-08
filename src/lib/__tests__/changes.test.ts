import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compareBundles, THRESHOLDS } from "../changes";
import type { ApiEntry } from "../ledger";
import { changesSinceLast, saveMemo, walletMemos, createWatch, loadWatch, saveCheck } from "../records";
import type { ReceiptBundle } from "../run";

const load = (n: string): ReceiptBundle => JSON.parse(readFileSync(path.join(__dirname, "../../../public/examples", `${n}.json`), "utf8"));

/** A later copy of a saved memo with some CoinGecko values changed, as if the token moved. */
function later(b: ReceiptBundle, edit: (token: ApiEntry, info: ApiEntry) => void, top10?: number): ReceiptBundle {
  const c: ReceiptBundle = JSON.parse(JSON.stringify(b));
  c.createdAt = new Date(new Date(b.createdAt).getTime() + 86_400_000).toISOString();
  const token = c.ledger.find((e) => e.kind === "api" && e.role === "token") as ApiEntry;
  const info = c.ledger.find((e) => e.kind === "api" && e.role === "info") as ApiEntry;
  edit(token, info);
  if (top10 !== undefined) {
    const d = c.ledger.find((e) => e.id === "D:top10_holder_share_pct");
    if (d && d.kind === "derived") d.value = top10;
  }
  return c;
}
type Attrs = { data: { attributes: Record<string, unknown> } };
const attrs = (e: ApiEntry) => (e.response as Attrs).data.attributes;

describe("compareBundles", () => {
  const bonk = load("bonk");

  it("finds no change and no flags between a memo and itself", () => {
    const c = compareBundles(bonk, bonk, "a", "b");
    expect(c.flags).toEqual([]);
    expect(c.items.every((i) => i.unit === "text" || i.delta === 0 || i.delta === null)).toBe(true);
  });

  it("reads each figure from the same ledger entry the memo cites", () => {
    const c = compareBundles(bonk, bonk, "a", "b");
    const price = c.items.find((i) => i.key === "price")!;
    expect(price.before.ref).toMatch(/^A\d+$/);
    expect(price.before.path).toBe("data.attributes.price_usd");
    expect(price.before.value).toBeCloseTo(Number(attrs(bonk.ledger.find((e) => e.id === price.before.ref) as ApiEntry).price_usd));
  });

  it("raises a red flag when liquidity drains and when concentration jumps", () => {
    const base = bonk.ledger.find((e) => e.id === "D:top10_holder_share_pct");
    const t10 = base && base.kind === "derived" ? (base.value as number) : 40;
    const next = later(bonk, (token) => {
      const a = attrs(token);
      a.total_reserve_in_usd = String(Number(a.total_reserve_in_usd) * 0.6);
    }, t10 + THRESHOLDS.top10RisePoints + 1);
    const c = compareBundles(bonk, next, "a", "b");
    expect(c.flags.map((f) => [f.key, f.level])).toEqual(expect.arrayContaining([["liquidity", "red"], ["top10", "red"]]));
    expect(c.items.find((i) => i.key === "liquidity")!.deltaPct).toBeCloseTo(-40, 5);
  });

  it("flags a mint authority that comes back", () => {
    const next = later(bonk, (_t, info) => { attrs(info).mint_authority = "SomeNewAuthority1111111111111111111111111"; });
    const c = compareBundles(bonk, next, "a", "b");
    expect(c.flags.find((f) => f.key === "mint_authority")?.level).toBe("red");
  });

  it("stays quiet for moves under the thresholds", () => {
    const next = later(bonk, (token) => {
      const a = attrs(token);
      a.total_reserve_in_usd = String(Number(a.total_reserve_in_usd) * 0.95);
      a.price_usd = String(Number(a.price_usd) * 0.9);
    });
    expect(compareBundles(bonk, next, "a", "b").flags).toEqual([]);
  });
});

describe("saved memos, wallet history and watches (file store)", () => {
  let dir = "";
  const payer = "9XE26uyFVf1uWBnAmY7tf3w7BSBnZK6pMTAsHUHdG2Rw";
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "receipts-"));
    process.env.RECEIPTS_DATA_DIR = dir;
    delete process.env.BLOB_READ_WRITE_TOKEN;
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("compares a new memo with the same wallet's previous memo on that token", async () => {
    const first = load("bonk");
    const second = later(first, (token) => { attrs(token).price_usd = String(Number(attrs(token).price_usd) * 0.5); });
    await saveMemo("sigOne11111111", first, payer, "memo");
    expect(await changesSinceLast(payer, "sigOne11111111", first)).toBeNull();
    await saveMemo("sigTwo22222222", second, payer, "memo");
    const c = await changesSinceLast(payer, "sigTwo22222222", second);
    expect(c?.previous.memoId).toBe("sigOne11111111");
    expect(c?.flags.find((f) => f.key === "price")?.level).toBe("amber");
    const list = await walletMemos(payer);
    expect(list.map((m) => m.memoId)).toEqual(["sigTwo22222222", "sigOne11111111"]);
  });

  it("stores a watch and its daily checks in order", async () => {
    const b = load("wif");
    await createWatch({ id: "watchSig3333333", token: b.address, payer, signature: "watchSig3333333", firstMemoId: "watchSig3333333", createdAt: b.createdAt, endsAt: "2099-01-01T00:00:00.000Z", days: 7 });
    await saveCheck("watchSig3333333", { date: "20261210", at: b.createdAt, memoId: "m2", status: "verified", changes: null });
    await saveCheck("watchSig3333333", { date: "20261209", at: b.createdAt, memoId: "m1", status: "verified", changes: null });
    const w = await loadWatch("watchSig3333333");
    expect(w?.checks.map((c) => c.date)).toEqual(["20261209", "20261210"]);
  });
});
