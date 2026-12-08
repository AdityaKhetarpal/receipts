// "Check a claim": types shared by the extractor, the data collector and the judge.
//
// The flow is: post text -> claims (rules or an LLM, only to FIND claims)
// -> CoinGecko data at the post's time -> deterministic verdicts (code only).

import type { LedgerEntry } from "../ledger";

/** What a claim is about. Each kind maps to one CoinGecko field (see judge.ts). */
export type ClaimKind =
  | "holders"               // "10k holders"
  | "top10_pct"             // "top 10 hold only 12%"
  | "mint_renounced"        // "mint revoked"
  | "freeze_revoked"        // "freeze revoked"
  | "authorities_renounced" // "renounced" / "contract renounced" (read as: mint AND freeze revoked)
  | "liquidity_usd"         // "$2M liquidity"
  | "lp_locked_pct"         // "LP burned" / "100% LP locked"
  | "market_cap_usd"        // "$5M mcap"
  | "fdv_usd"               // "$20M FDV"
  | "price_usd"             // "price $0.0021"
  | "price_change_pct"      // "up 300% this week", "10x today"
  | "volume_24h_usd"        // "$1M volume"
  | "dev_holding_pct"       // "dev holds 0%"
  | "on_coingecko"          // "listed on CoinGecko"
  | "unsupported";          // a factual claim with no public data source here: "doxxed team", "audited", "CEX listing"

export type Comparator = "approx" | "at_least" | "at_most";

export interface ExtractedClaim {
  id: string;          // "k1", "k2", ...
  kind: ClaimKind;
  quote: string;       // the exact words from the post (must appear in the post verbatim)
  value: number | null; // stated number (USD, %, count); null for yes/no claims
  comparator: Comparator;
  /** Half of the stated number's last significant unit ("10k" -> 500). Rounding the poster is allowed. */
  precision?: number;
  windowHours?: number; // for price_change_pct: "today" = 24, "this week" = 168
  topic?: string;      // for unsupported: what it is about ("team doxxed")
}

export type Verdict = "true" | "false" | "cant_check";

/** Which data a verdict used. */
export type Basis = "at_post_time" | "live" | "none";

export interface Source {
  ref: string;   // ledger id, e.g. "A3"
  path: string;  // JSON path in that response, e.g. "data.attributes.holders.count"
  value: unknown;
}

export interface ClaimResult {
  claim: ExtractedClaim;
  verdict: Verdict;
  basis: Basis;
  actual: number | string | boolean | null; // what the data says
  /** The accepted range for "true", e.g. [9500, 10500], when the claim is a number. */
  accepted?: [number, number];
  reason: string;      // one plain-English sentence
  sources: Source[];
  dataTime?: string;   // ISO time of the data point used
}

export interface ResolvedPost {
  text: string;
  url: string | null;
  postId: string | null;
  postedAt: string | null;          // ISO, from the post id or the user
  postedAtSource: "post_id" | "user" | null;
  token: string | null;             // Solana mint
  tokenSource: "post" | "user" | null;
}

export interface CheckBundle {
  version: 1;
  id: string;
  createdAt: string;
  post: ResolvedPost;
  tokenName: string | null;
  tokenSymbol: string | null;
  extractor: string;          // "rules" or a model id
  results: ClaimResult[];
  counts: Record<Verdict, number>;
  ledger: LedgerEntry[];
  payment?: { signature: string; cluster: string } | null;
}
