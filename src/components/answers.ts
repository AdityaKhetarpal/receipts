// The six plain answers shown on the home page and on every memo.
// Each answer is built from a memo claim when the memo has one (so the in-browser check
// covers it, and faking it is caught), and otherwise straight from the data log.
// Nothing here is invented: every value is a CoinGecko field or a metric computed in code.

import { Ledger, resolvePath } from "@/lib/ledger";
import type { Claim, Memo } from "@/lib/memo-schema";
import type { VerificationReport } from "@/lib/verifier";
import { SAVED_EXAMPLES } from "@/lib/examples";
import { formatValue } from "@/lib/format";

/** The saved checks that ship with the site, in public/examples. */
export const SAVED = SAVED_EXAMPLES.map((e) => ({ slug: e.slug, label: e.label, name: e.name, logo: e.logo, group: e.group }));
/** Saved checks shown as tabs in the first section, and as cards under "See a finished memo". */
export const HERO_SAVED = SAVED.filter((s) => s.group === "hero");
export const SHOWCASE_SAVED = SAVED.filter((s) => s.group === "showcase");

export type Answer = {
  key: string;
  question: string;
  answer: string;
  source: "CoinGecko" | "Calculated in code";
  claimId?: string;          // present when the figure is a checked memo claim
  status: "pass" | "fail" | "unchecked" | "missing";
};

type Spec = { key: string; question: string; ref: string; path?: string; render: (v: number | string | null, extra: Record<string, number | null>) => string };

const authority = (v: number | string | null, what: string) =>
  v === null || v === undefined || v === "" ? "Unknown: CoinGecko has no value" :
  String(v).toLowerCase() === "no" ? `No. ${what} authority is off` : `Yes. ${what} authority is still set`;

const SPECS: Spec[] = [
  { key: "holders", question: "Who holds it?", ref: "D:top10_holder_share_pct",
    render: (v) => (typeof v === "number" ? `10 largest wallets hold ${formatValue(v, "pct")}` : "Not enough holder data") },
  { key: "mint", question: "Can more be made?", ref: "role:info", path: "data.attributes.mint_authority",
    render: (v) => authority(v, "Mint") },
  { key: "freeze", question: "Can wallets be frozen?", ref: "role:info", path: "data.attributes.freeze_authority",
    render: (v) => authority(v, "Freeze") },
  { key: "liquidity", question: "Is there enough liquidity?", ref: "D:liquidity_to_mcap_ratio",
    render: (v, x) => typeof v === "number"
      ? `${formatValue(v * 100, "pct")} of market cap${typeof x.peer === "number" ? `, similar tokens ${formatValue(x.peer * 100, "pct")}` : ""}`
      : "Not enough pool data" },
  { key: "spread", question: "How spread out is it?", ref: "D:largest_pool_liquidity_share_pct",
    render: (v) => (typeof v === "number" ? `Largest pool holds ${formatValue(v, "pct")} of liquidity` : "Not enough pool data") },
  { key: "trend", question: "Where is the price heading?", ref: "D:price_change_30d_pct",
    render: (v) => (typeof v === "number" ? `${v > 0 ? "+" : ""}${formatValue(v, "pct")} over 30 days` : "Not enough price history") },
];

function ledgerValue(ledger: Ledger, ref: string, path?: string): number | string | null {
  const e = ledger.get(ref);
  if (!e) return null;
  if (e.kind === "derived") return e.value;
  const v = resolvePath(e.response, path ?? "");
  return typeof v === "number" || typeof v === "string" ? v : null;
}

function findClaim(memo: Memo, ref: string, path?: string): Claim | undefined {
  return memo.claims.find((c) => c.source.ref === ref && (path === undefined || c.source.path === path));
}

export function sixAnswers(memo: Memo, ledger: Ledger, report: VerificationReport): Answer[] {
  const checks = new Map(report.claimChecks.map((c) => [c.id, c.status]));
  const peerClaim = findClaim(memo, "D:comparables_median_liquidity_to_mcap");
  const peer = peerClaim && typeof peerClaim.value === "number" ? peerClaim.value : (ledgerValue(ledger, "D:comparables_median_liquidity_to_mcap") as number | null);
  return SPECS.map((spec) => {
    // "role:info" means the token info answer, whatever its id is in this run (A1 in some runs, A2 in others).
    const s = spec.ref.startsWith("role:") ? { ...spec, ref: ledger.byRole(spec.ref.slice(5))?.id ?? "" } : spec;
    const claim = findClaim(memo, s.ref, s.path);
    const value = claim ? claim.value : ledgerValue(ledger, s.ref, s.path);
    const status: Answer["status"] = claim ? (checks.get(claim.id) ?? "unchecked") : value === null ? "missing" : "unchecked";
    return {
      key: s.key,
      question: s.question,
      answer: s.render(value, { peer }),
      source: spec.ref.startsWith("D:") ? "Calculated in code" : "CoinGecko",
      claimId: claim?.id,
      status,
    };
  });
}

export const RATING: Record<Memo["verdict"]["rating"], { label: string; tone: "ok" | "warn" | "bad" | "mute" }> = {
  lower_risk: { label: "Lower risk", tone: "ok" },
  moderate_risk: { label: "Moderate risk", tone: "warn" },
  higher_risk: { label: "Higher risk", tone: "bad" },
  insufficient_data: { label: "Not enough data", tone: "mute" },
};

/** Raise one numeric claim by 25% in the browser: the "Try to fake a number" test. */
export function fakeOne(memo: Memo, preferId?: string): { memo: Memo; claimId: string | null; label: string | null } {
  const target =
    memo.claims.find((c) => c.id === preferId && typeof c.value === "number" && c.value !== 0) ??
    memo.claims.find((c) => typeof c.value === "number" && c.value !== 0);
  if (!target) return { memo, claimId: null, label: null };
  const bumped = Number(((target.value as number) * 1.25).toPrecision(4));
  return {
    claimId: target.id,
    label: target.text,
    memo: { ...memo, claims: memo.claims.map((c) => (c.id === target.id ? { ...c, value: bumped } : c)) },
  };
}
