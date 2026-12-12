// Rule-based claim finder. No LLM, so a judge can run "Check a claim" with only
// a CoinGecko key. It only FINDS claims and copies the exact words; whether a
// claim is true is decided later by judge.ts against CoinGecko data.

import type { ClaimKind, Comparator, ExtractedClaim } from "./types";

// ---------- numbers ----------

// "$2.5M", "10k", "10,000", "1.2 million", "$0.0021"
const NUM = String.raw`\$?\s?(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(?:k|m|mm|b|bn|thousand|million|billion)?\b`;
const MULT: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

export function parseNumber(raw: string): number | null {
  const m = raw.replace(/\$/g, "").trim().match(/^(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?([a-z]+)?$/i);
  if (!m) return null;
  const base = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const suffix = m[2]?.toLowerCase();
  if (suffix && !(suffix in MULT)) return null;
  return base * (suffix ? MULT[suffix] : 1);
}

/**
 * How precise a stated number is: half of its last significant unit.
 * "10k" -> 500, "2.5M" -> 50,000, "12%" -> 0.5, "10,000" -> 5,000 (trailing zeros read as rounding).
 */
export function halfUnit(raw: string): number {
  const m = raw.replace(/\$/g, "").trim().match(/^(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?([a-z]+)?$/i);
  if (!m) return 0;
  const digits = m[1].replace(/,/g, "");
  const mult = m[2] ? MULT[m[2].toLowerCase()] ?? 1 : 1;
  let unit: number;
  if (digits.includes(".")) {
    unit = 10 ** -digits.split(".")[1].length;
  } else {
    const zeros = digits.match(/0*$/)![0].length;
    unit = 10 ** Math.min(zeros, digits.length - 1);
  }
  return (unit * mult) / 2;
}

// ---------- comparator words ----------

const AT_LEAST = /(?:over|more than|above|at least|>|>=|north of|almost|nearly)\s*$/i;
const AT_MOST = /(?:under|less than|below|only|just|<|<=|sub|max|maximum|barely)\s*$/i;

function comparatorFrom(before: string, after = ""): Comparator {
  if (/^\s*\+/.test(after)) return "at_least"; // "10k+ holders"
  if (AT_LEAST.test(before)) return "at_least";
  if (AT_MOST.test(before)) return "at_most";
  return "approx";
}

// ---------- patterns ----------

interface Rule {
  kind: ClaimKind;
  re: RegExp;
  /** pulls the number text out of the match (named group "n"), plus window etc. */
  build?: (m: RegExpMatchArray) => Partial<ExtractedClaim> | null;
}

const W = String.raw`[\s:=\-–—]*`; // separators like "liq: $2M" or "MC - 500k"
const CMP = String.raw`(?<cmp>(?:over|more than|above|at least|under|less than|below|only|just|sub|almost|nearly|~|≈|about|around|>|<)\s*)?`;

const RULES: Rule[] = [
  // holders
  { kind: "holders", re: new RegExp(String.raw`${CMP}(?<n>${NUM})(?<plus>\+)?\s*(?:holders|hodlers|holder count|wallets holding)`, "gi") },
  { kind: "holders", re: new RegExp(String.raw`(?:holders|holder count)${W}${CMP}(?<n>${NUM})(?<plus>\+)?`, "gi") },

  // top 10 share
  { kind: "top10_pct", re: new RegExp(String.raw`top\s*(?:10|ten)(?:\s*(?:holders?|wallets?))?\s*(?:hold|own|have|holding|at|=|:)?\s*${CMP}(?<n>\d+(?:\.\d+)?)\s*%`, "gi") },
  { kind: "top10_pct", re: new RegExp(String.raw`${CMP}(?<n>\d+(?:\.\d+)?)\s*%\s*(?:held by|in|owned by)\s*(?:the\s*)?top\s*(?:10|ten)`, "gi") },

  // authorities
  { kind: "mint_renounced", re: /\bmint(?:\s*authority)?\s*(?:is\s*|has been\s*)?(?:renounced|revoked|disabled|burn(?:ed|t)|off|null)\b|\b(?:renounced|revoked|no)\s*mint(?:\s*authority)?\b|\bnon[-\s]?mintable\b/gi },
  { kind: "freeze_revoked", re: /\bfreeze(?:\s*authority)?\s*(?:is\s*|has been\s*)?(?:renounced|revoked|disabled|off|null)\b|\b(?:revoked|no)\s*freeze(?:\s*authority)?\b/gi },
  { kind: "authorities_renounced", re: /\b(?:contract|ca|ownership|dev|token)\s*(?:is\s*)?renounced\b|\bfully\s*renounced\b|\brenounced\s*(?:contract|ca|ownership)\b|(?:^|[\s✅•\-])renounced(?:\s*✅)?\s*$/gim },

  // LP locked / burned (before liquidity so "$2M LP" vs "LP burned" don't clash)
  { kind: "lp_locked_pct", re: new RegExp(String.raw`(?:(?<n>\d+(?:\.\d+)?)\s*%\s*)?(?:of\s*)?(?:the\s*)?(?:lp|liquidity|liq)\s*(?:is\s*|has been\s*)?(?:(?<n2>\d+(?:\.\d+)?)\s*%\s*)?(?:locked|burn(?:ed|t))`, "gi"),
    build: (m) => {
      const n = m.groups?.n ?? m.groups?.n2;
      return { value: n ? Number(n) : 100, precision: n ? halfUnit(n) : 0, comparator: n ? "approx" : "at_least" };
    } },
  { kind: "lp_locked_pct", re: /\b(?:locked|burn(?:ed|t))\s*(?:lp|liquidity|liq)\b/gi, build: () => ({ value: 100, comparator: "at_least" }) },

  // liquidity in USD
  { kind: "liquidity_usd", re: new RegExp(String.raw`${CMP}(?<n>${NUM})(?<plus>\+)?\s*(?:in\s*)?(?:liq|liquidity|lp)\b(?!\s*(?:is\s*)?(?:\d+\s*%\s*)?(?:locked|burn))`, "gi") },
  { kind: "liquidity_usd", re: new RegExp(String.raw`\b(?:liq|liquidity)${W}(?:of\s*|is\s*|at\s*)?${CMP}(?<n>${NUM})(?<plus>\+)?(?!\s*%)`, "gi") },

  // market cap and FDV
  { kind: "market_cap_usd", re: new RegExp(String.raw`${CMP}(?<n>${NUM})(?<plus>\+)?\s*(?:mc|mcap|market\s*cap|marketcap)\b`, "gi") },
  { kind: "market_cap_usd", re: new RegExp(String.raw`\b(?:mc|mcap|market\s*cap|marketcap)${W}(?:of\s*|is\s*|at\s*)?${CMP}(?<n>${NUM})(?<plus>\+)?(?!\s*%)`, "gi") },
  { kind: "fdv_usd", re: new RegExp(String.raw`${CMP}(?<n>${NUM})(?<plus>\+)?\s*fdv\b`, "gi") },
  { kind: "fdv_usd", re: new RegExp(String.raw`\bfdv${W}(?:of\s*|is\s*|at\s*)?${CMP}(?<n>${NUM})(?<plus>\+)?(?!\s*%)`, "gi") },

  // price
  { kind: "price_usd", re: new RegExp(String.raw`\bprice${W}(?:of\s*|is\s*|at\s*|now\s*)?${CMP}(?<n>\$\s?\d+(?:\.\d+)?)`, "gi") },

  // volume
  { kind: "volume_24h_usd", re: new RegExp(String.raw`${CMP}(?<n>${NUM})(?<plus>\+)?\s*(?:in\s*)?(?:24\s*h(?:r|rs)?\s*)?(?:vol|volume)\b`, "gi") },
  { kind: "volume_24h_usd", re: new RegExp(String.raw`\b(?:24\s*h(?:r|rs)?\s*)?(?:vol|volume)${W}(?:of\s*|is\s*|at\s*)?${CMP}(?<n>${NUM})(?<plus>\+)?(?!\s*%)`, "gi") },

  // price change: "up 300% this week", "+45% today", "pumped 120% in 24h", "10x this week"
  { kind: "price_change_pct", re: new RegExp(String.raw`(?:\b(?:up|pumped|ran|rallied|mooned|gained)\s*|\+)(?<n>\d+(?:\.\d+)?)\s*%(?:\s*(?:in|over|since)?\s*(?<w>today|24\s*h(?:rs?|ours?)?|(?:the\s*)?(?:last|past)\s*(?:24\s*h(?:ours?)?|day|week|7\s*days)|(?:this|a|one|1)\s*week|7\s*d(?:ays)?|1\s*h(?:our|r)?|(?:an|one|the last)\s*hour))?`, "gi"),
    build: (m) => ({ value: Number(m.groups!.n), precision: halfUnit(m.groups!.n), comparator: "approx", windowHours: windowOf(m.groups?.w) }) },
  { kind: "price_change_pct", re: new RegExp(String.raw`\b(?<x>\d+(?:\.\d+)?)\s*x\b(?:\s*(?:in|over|since)?\s*(?<w>today|24\s*h(?:rs?|ours?)?|(?:the\s*)?(?:last|past)\s*(?:24\s*h(?:ours?)?|day|week|7\s*days)|(?:this|a|one|1)\s*week|7\s*d(?:ays)?))`, "gi"),
    build: (m) => ({ value: (Number(m.groups!.x) - 1) * 100, comparator: "approx", windowHours: windowOf(m.groups?.w) }) },

  // dev holdings
  { kind: "dev_holding_pct", re: new RegExp(String.raw`\bdev(?:eloper)?(?:\s*wallet)?\s*(?:holds|has|owns|holding|=|:)\s*${CMP}(?<n>\d+(?:\.\d+)?)\s*%`, "gi") },
  { kind: "dev_holding_pct", re: /\bdev(?:eloper)?(?:\s*wallet)?\s*(?:holds|has|owns)\s*(?:no|zero|nothing|0)\b(?!\s*\.\d)|\bno\s*dev\s*(?:tokens|bags|holdings|supply)\b|\bdev\s*(?:wallet\s*)?(?:is\s*)?empty\b/gi,
    build: () => ({ value: 0, comparator: "at_most" }) },

  // CoinGecko listing
  { kind: "on_coingecko", re: /\b(?:listed\s*on|now\s*on|live\s*on)\s*coin\s*gecko\b|\bcoin\s*gecko\s*listed\b|\bcg\s*listed\b|\blisted\s*on\s*cg\b/gi },

  // Facts with no public data source in this app: shown as "Can't check", never guessed.
  { kind: "unsupported", re: /\b(?:team\s*(?:is\s*)?)?doxx?ed(?:\s*team)?\b/gi, build: () => ({ topic: "team identity (doxxed)" }) },
  { kind: "unsupported", re: /\b(?:fully\s*)?audited\b|\baudit\s*(?:passed|done|complete)\b/gi, build: () => ({ topic: "a security audit" }) },
  { kind: "unsupported", re: /\bkyc(?:'d|ed)?\b/gi, build: () => ({ topic: "KYC of the team" }) },
  { kind: "unsupported", re: /\b(?:cex|binance|coinbase|bybit|okx|kucoin|gate\.?io|mexc)\s*(?:listing|listed|incoming|soon)\b|\blisted\s*on\s*(?:binance|coinbase|bybit|okx|kucoin)\b/gi, build: () => ({ topic: "an exchange listing" }) },
  { kind: "unsupported", re: /\bpartner(?:ship|ed)\s*with\b/gi, build: () => ({ topic: "a partnership" }) },
];

function windowOf(w?: string): number | undefined {
  if (!w) return undefined;
  const s = w.toLowerCase().replace(/\s+/g, " ");
  if (/hour|\b1 ?h/.test(s)) return 1;
  if (/week|7 ?d/.test(s)) return 168;
  if (/today|24|day/.test(s)) return 24;
  return undefined;
}

/** Find the claims in a post. Overlapping matches of the same kind keep the first one. */
export function extractWithRules(text: string): ExtractedClaim[] {
  const found: (ExtractedClaim & { start: number; end: number })[] = [];
  for (const rule of RULES) {
    for (const m of text.matchAll(rule.re)) {
      const quote = m[0].trim();
      if (!quote) continue;
      const start = (m.index ?? 0) + m[0].indexOf(quote);
      const end = start + quote.length;
      if (found.some((f) => (f.kind === rule.kind || overlapsNumberClaim(f, rule.kind)) && start < f.end && end > f.start)) continue;

      let claim: Partial<ExtractedClaim> = {};
      if (rule.build) {
        const b = rule.build(m);
        if (!b) continue;
        claim = b;
      } else {
        const n = m.groups?.n;
        if (!n) {
          claim = { value: null, comparator: "approx" };
        } else {
          const value = parseNumber(n);
          if (value === null) continue;
          const cmpWord = m.groups?.cmp ?? "";
          claim = { value, precision: halfUnit(n), comparator: m.groups?.plus ? "at_least" : comparatorFrom(cmpWord) };
        }
      }
      found.push({
        id: "",
        kind: rule.kind,
        quote,
        value: claim.value ?? null,
        comparator: claim.comparator ?? "approx",
        ...(claim.precision !== undefined ? { precision: claim.precision } : {}),
        ...(claim.windowHours !== undefined ? { windowHours: claim.windowHours } : {}),
        ...(claim.topic ? { topic: claim.topic } : {}),
        start,
        end,
      });
    }
  }
  return found
    .sort((a, b) => a.start - b.start)
    .map((f, i) => {
      const { start, end, ...c } = f;
      void start;
      void end;
      return { ...c, id: `k${i + 1}` };
    });
}

// "$2M liquidity" must not also be read as "$2M market cap" etc. Number claims on the same words clash.
const NUMBER_KINDS = new Set<ClaimKind>(["holders", "liquidity_usd", "market_cap_usd", "fdv_usd", "volume_24h_usd", "price_usd"]);
function overlapsNumberClaim(f: ExtractedClaim, kind: ClaimKind) {
  return NUMBER_KINDS.has(f.kind) && NUMBER_KINDS.has(kind);
}

/** Exported for the LLM extractor's guard: is this quote really in the post? */
export function quoteInPost(quote: string, post: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return quote.trim().length > 0 && norm(post).includes(norm(quote));
}
