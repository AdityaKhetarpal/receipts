// The memo is structured data, not free text.
// Every figure lives in a claim with a machine-checkable source.
// Prose never contains digits: it embeds claims as {{c1}}, {{c2}} placeholders,
// and the UI renders the verified value plus a footnote in their place.

import { z } from "zod";

export const SECTION_KEYS = [
  "snapshot",
  "liquidity",
  "holder_concentration",
  "security_flags",
  "versus_comparables",
  "risks",
  "verdict",
] as const;

export const SECTION_TITLES: Record<(typeof SECTION_KEYS)[number], string> = {
  snapshot: "Snapshot",
  liquidity: "Liquidity",
  holder_concentration: "Who holds it",
  security_flags: "Security flags",
  versus_comparables: "Compared with similar tokens",
  risks: "Risks",
  verdict: "Verdict",
};

export const UNITS = ["usd", "pct", "ratio", "count", "percentile", "text"] as const;

export const ClaimSchema = z.object({
  id: z.string().describe("Unique claim id: c1, c2, c3 ..."),
  text: z.string().describe("Short label for the figure, e.g. 'Top-10 holder share'"),
  value: z
    .union([z.number(), z.string()])
    .describe("The figure. Numbers as plain JSON numbers with at least 3 significant figures (no rounding to 1-2 figures). Text values (e.g. mint_authority 'no') as strings, copied exactly."),
  unit: z.enum(UNITS),
  source: z.object({
    ref: z.string().describe("Ledger id: an API entry like 'A3' or a derived metric like 'D:top10_holder_share_pct'"),
    path: z.string().describe("JSON path inside the API entry's response, e.g. 'data.attributes.holders.count'. Empty string for derived metrics."),
  }),
});

export const SectionSchema = z.object({
  key: z.enum(SECTION_KEYS),
  prose: z
    .string()
    .describe("2-4 sentences. Contains NO digits at all. Every figure appears only as a {{claim_id}} placeholder."),
});

export const MemoSchema = z.object({
  claims: z.array(ClaimSchema),
  sections: z.array(SectionSchema),
  verdict: z.object({
    rating: z.enum(["lower_risk", "moderate_risk", "higher_risk", "insufficient_data"]),
    confidence: z.enum(["low", "medium", "high"]),
    confidence_reason: z.string().describe("Why this confidence level, in one sentence, no digits."),
  }),
});

export type Claim = z.infer<typeof ClaimSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type Memo = z.infer<typeof MemoSchema>;
