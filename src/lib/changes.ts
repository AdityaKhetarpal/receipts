// "What changed since your last memo": compare the key figures of two saved memos.
// Every value is read straight from each memo's own ledger (same CoinGecko call
// and JSON path the memo cites), so a change carries a source on both sides.
// Flags are fixed rules with thresholds in code, never model judgement.

import { Ledger, resolvePath, toNumber } from "./ledger";
import type { ReceiptBundle } from "./run";

export type FigureUnit = "usd" | "pct" | "ratio" | "count" | "text";

export interface FigureValue {
  value: number | string | null;
  ref: string; // ledger id in that memo, e.g. "A2" or "D:top10_holder_share_pct"
  path: string; // JSON path inside the API response ("" for a derived figure)
}

export interface ChangeItem {
  key: string;
  label: string;
  unit: FigureUnit;
  before: FigureValue;
  after: FigureValue;
  /** after - before, for numbers (percentage points for pct figures). */
  delta: number | null;
  /** Relative change in percent, for usd/count/ratio figures. */
  deltaPct: number | null;
}

export interface ChangeFlag {
  key: string;
  level: "red" | "amber";
  message: string;
}

export interface Changes {
  previous: { memoId: string; createdAt: string };
  current: { memoId: string; createdAt: string };
  items: ChangeItem[];
  flags: ChangeFlag[];
  verdict: { before: string; after: string };
}

/** Thresholds for the flags. Kept here so the README and tests can quote them. */
export const THRESHOLDS = {
  liquidityDropRedPct: 25,
  liquidityDropAmberPct: 10,
  top10RisePoints: 3,
  holdersDropPct: 2,
  priceDropPct: 20,
  largestPoolRisePoints: 10,
} as const;

interface FigureSpec {
  key: string;
  label: string;
  unit: FigureUnit;
  read: (l: Ledger) => FigureValue;
}

function apiFigure(l: Ledger, role: string, p: string): FigureValue {
  const e = l.byRole(role);
  if (!e || e.status !== 200) return { value: null, ref: e?.id ?? "", path: p };
  const raw = resolvePath(e.response, p);
  return { value: raw === null || raw === undefined ? null : toNumber(raw), ref: e.id, path: p };
}

function textFigure(l: Ledger, role: string, p: string): FigureValue {
  const e = l.byRole(role);
  const raw = e && e.status === 200 ? resolvePath(e.response, p) : undefined;
  return { value: raw === null || raw === undefined ? null : String(raw), ref: e?.id ?? "", path: p };
}

function derivedFigure(l: Ledger, name: string): FigureValue {
  const d = l.derived(name);
  return { value: d?.value ?? null, ref: `D:${name}`, path: "" };
}

const FIGURES: FigureSpec[] = [
  { key: "price", label: "Price", unit: "usd", read: (l) => apiFigure(l, "token", "data.attributes.price_usd") },
  { key: "market_cap", label: "Market cap", unit: "usd", read: (l) => {
    const m = apiFigure(l, "token", "data.attributes.market_cap_usd");
    return m.value ? m : apiFigure(l, "token", "data.attributes.fdv_usd");
  } },
  { key: "liquidity", label: "DEX liquidity", unit: "usd", read: (l) => apiFigure(l, "token", "data.attributes.total_reserve_in_usd") },
  { key: "holders", label: "Holders", unit: "count", read: (l) => apiFigure(l, "info", "data.attributes.holders.count") },
  { key: "top10", label: "Top-10 holder share", unit: "pct", read: (l) => derivedFigure(l, "top10_holder_share_pct") },
  { key: "liquidity_to_mcap", label: "Liquidity to market cap", unit: "ratio", read: (l) => derivedFigure(l, "liquidity_to_mcap_ratio") },
  { key: "largest_pool", label: "Largest pool's share of liquidity", unit: "pct", read: (l) => derivedFigure(l, "largest_pool_liquidity_share_pct") },
  { key: "mint_authority", label: "Mint authority", unit: "text", read: (l) => textFigure(l, "info", "data.attributes.mint_authority") },
  { key: "freeze_authority", label: "Freeze authority", unit: "text", read: (l) => textFigure(l, "info", "data.attributes.freeze_authority") },
  { key: "honeypot", label: "Honeypot flag", unit: "text", read: (l) => textFigure(l, "info", "data.attributes.is_honeypot") },
];

const RATING_ORDER = ["lower_risk", "moderate_risk", "higher_risk"];
const RATING_LABEL: Record<string, string> = {
  lower_risk: "lower risk", moderate_risk: "moderate risk", higher_risk: "higher risk", insufficient_data: "not enough data",
};

const pctChange = (a: number, b: number) => (a === 0 ? null : ((b - a) / Math.abs(a)) * 100);
const isRevoked = (v: FigureValue["value"]) => v === null || v === "no" || v === "" || v === "false";

export function compareBundles(prev: ReceiptBundle, next: ReceiptBundle, prevId: string, nextId: string): Changes {
  const a = new Ledger(prev.ledger);
  const b = new Ledger(next.ledger);
  const items: ChangeItem[] = FIGURES.map((f) => {
    const before = f.read(a);
    const after = f.read(b);
    const nums = typeof before.value === "number" && typeof after.value === "number";
    return {
      key: f.key, label: f.label, unit: f.unit, before, after,
      delta: nums ? (after.value as number) - (before.value as number) : null,
      deltaPct: nums && f.unit !== "pct" ? pctChange(before.value as number, after.value as number) : null,
    };
  });

  const by = (k: string) => items.find((i) => i.key === k)!;
  const flags: ChangeFlag[] = [];
  for (const k of ["mint_authority", "freeze_authority"]) {
    const i = by(k);
    if (isRevoked(i.before.value) && !isRevoked(i.after.value)) {
      flags.push({ key: k, level: "red", message: `${i.label} is now set (${i.after.value}). It was revoked in the previous memo.` });
    }
  }
  const hp = by("honeypot");
  if (hp.before.value !== "yes" && hp.after.value === "yes") flags.push({ key: "honeypot", level: "red", message: "CoinGecko now flags this token as a honeypot." });

  const liq = by("liquidity");
  if (liq.deltaPct !== null && liq.deltaPct <= -THRESHOLDS.liquidityDropRedPct) {
    flags.push({ key: "liquidity", level: "red", message: `Liquidity fell ${Math.abs(liq.deltaPct).toFixed(1)}%.` });
  } else if (liq.deltaPct !== null && liq.deltaPct <= -THRESHOLDS.liquidityDropAmberPct) {
    flags.push({ key: "liquidity", level: "amber", message: `Liquidity fell ${Math.abs(liq.deltaPct).toFixed(1)}%.` });
  }
  const t10 = by("top10");
  if (t10.delta !== null && t10.delta >= THRESHOLDS.top10RisePoints) {
    flags.push({ key: "top10", level: "red", message: `The top ten wallets now hold ${t10.delta.toFixed(1)} points more of supply.` });
  }
  const h = by("holders");
  if (h.deltaPct !== null && h.deltaPct <= -THRESHOLDS.holdersDropPct) {
    flags.push({ key: "holders", level: "amber", message: `Holder count fell ${Math.abs(h.deltaPct).toFixed(1)}%.` });
  }
  const p = by("price");
  if (p.deltaPct !== null && p.deltaPct <= -THRESHOLDS.priceDropPct) {
    flags.push({ key: "price", level: "amber", message: `Price fell ${Math.abs(p.deltaPct).toFixed(1)}%.` });
  }
  const lp = by("largest_pool");
  if (lp.delta !== null && lp.delta >= THRESHOLDS.largestPoolRisePoints) {
    flags.push({ key: "largest_pool", level: "amber", message: `Liquidity is more concentrated: the largest pool's share rose ${lp.delta.toFixed(1)} points.` });
  }
  const vb = prev.memo.verdict.rating, va = next.memo.verdict.rating;
  if (RATING_ORDER.includes(vb) && RATING_ORDER.includes(va) && RATING_ORDER.indexOf(va) > RATING_ORDER.indexOf(vb)) {
    flags.push({ key: "verdict", level: "amber", message: `The rule-based verdict moved from ${RATING_LABEL[vb]} to ${RATING_LABEL[va]}.` });
  }

  return {
    previous: { memoId: prevId, createdAt: prev.createdAt },
    current: { memoId: nextId, createdAt: next.createdAt },
    items,
    flags,
    verdict: { before: RATING_LABEL[vb] ?? vb, after: RATING_LABEL[va] ?? va },
  };
}
