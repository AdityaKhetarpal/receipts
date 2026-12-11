import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Ledger } from "../ledger";
import { ledgerDigest } from "../memo";
import { writerChain } from "../run";

afterEach(() => vi.unstubAllEnvs());

describe("writer chain", () => {
  it("backs Gemini with Groq and then the template when a Groq key is set", () => {
    vi.stubEnv("GROQ_API_KEY", "test");
    expect(writerChain("gemini")).toEqual(["gemini", "groq", "template"]);
    expect(writerChain("claude")).toEqual(["claude", "groq", "template"]);
  });
  it("skips Groq without a key, and the template writer stands alone", () => {
    vi.stubEnv("GROQ_API_KEY", "");
    expect(writerChain("gemini")).toEqual(["gemini", "template"]);
    expect(writerChain("template")).toEqual(["template"]);
    vi.stubEnv("GROQ_API_KEY", "test");
    expect(writerChain("groq")).toEqual(["groq", "template"]);
  });
});

describe("ledger digest", () => {
  it("stays small enough for free-tier per-minute limits but keeps every figure a memo cites", () => {
    const b = JSON.parse(readFileSync(path.join(process.cwd(), "public/examples/bonk.json"), "utf8"));
    const d = ledgerDigest(new Ledger(b.ledger));
    expect(d.length).toBeLessThan(16_000); // about 4K tokens with the instructions
    for (const p of ["data.attributes.price_usd", "data.attributes.total_reserve_in_usd", "data.attributes.holders.count", "data.attributes.mint_authority", "data.attributes.volume_usd.h24"]) {
      expect(d).toContain(p);
    }
    expect(d).not.toContain("transactions.m5");
    expect(d).not.toContain("launchpad_details");
  });
});
