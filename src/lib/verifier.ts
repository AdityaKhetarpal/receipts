// The verifier. Deterministic code, no LLM.
// A memo is "verified" only if:
//   1. every claim's source resolves in the ledger, and the stated value
//      matches the source value within rounding tolerance;
//   2. the prose contains no figure that isn't a {{claim}} placeholder;
//   3. every placeholder points at a real claim, and every section is present once.

import { Ledger, resolvePath, toNumber } from "./ledger";
import { SECTION_KEYS, type Claim, type Memo } from "./memo-schema";

export interface ClaimCheck {
  id: string;
  status: "pass" | "fail";
  stated: number | string;
  actual: unknown;
  reason?: string;
}

export interface ProseIssue {
  section: string;
  kind: "unbacked_number" | "unknown_placeholder" | "missing_section" | "duplicate_section" | "uses_failed_claim";
  detail: string;
}

export interface VerificationReport {
  passed: boolean;
  claimChecks: ClaimCheck[];
  proseIssues: ProseIssue[];
  failures: string[]; // plain-English list, fed back to the model on retry
  checkedAt: string;
}

// ---------- rounding-aware numeric comparison ----------

/** Number of decimal places in the stated figure. Negative = rounded to tens, hundreds... */
export function statedDecimals(n: number): number {
  const str = Math.abs(n).toString();
  if (str.includes("e")) {
    const [mant, expStr] = str.split("e");
    const mantDec = (mant.split(".")[1] ?? "").length;
    return mantDec - Number(expStr);
  }
  const frac = str.split(".")[1];
  if (frac) return frac.length;
  if (n === 0) return 0;
  const trailingZeros = str.match(/0*$/)![0].length;
  return -trailingZeros;
}

export const MAX_RELATIVE_ERROR = 0.01; // 1%: rounding must keep at least ~3 significant figures

/**
 * True if `stated` is `actual` rounded to the precision `stated` is written in,
 * and that rounding is no coarser than 1% of the true value.
 */
export function withinRounding(stated: number, actual: number): { ok: boolean; reason?: string } {
  if (stated === actual) return { ok: true };
  const diff = Math.abs(stated - actual);
  const tol = 0.5 * Math.pow(10, -statedDecimals(stated));
  // toPrecision(12) drops floating-point noise such as 40.799600000000005 from the message.
  const shown = Number(actual.toPrecision(12));
  if (diff > tol * (1 + 1e-9) + 1e-15) {
    return { ok: false, reason: `stated ${stated} but source is ${shown} (difference ${diff.toPrecision(3)} exceeds rounding tolerance ${tol})` };
  }
  if (actual !== 0 && diff / Math.abs(actual) > MAX_RELATIVE_ERROR) {
    return { ok: false, reason: `stated ${stated} is too coarse a rounding of ${shown} (${((diff / Math.abs(actual)) * 100).toFixed(2)}% off; keep at least 3 significant figures)` };
  }
  return { ok: true };
}

// ---------- claim checks ----------

export function checkClaim(claim: Claim, ledger: Ledger): ClaimCheck {
  const base = { id: claim.id, stated: claim.value };
  const fail = (reason: string, actual: unknown = undefined): ClaimCheck => ({ ...base, status: "fail", actual, reason });

  const entry = ledger.get(claim.source.ref);
  if (!entry) return fail(`source ${claim.source.ref} does not exist in the ledger`);

  let actual: unknown;
  if (entry.kind === "derived") {
    if (entry.value === null) return fail(`derived metric ${entry.id} has no value (${entry.note ?? "not computed"})`, null);
    if (claim.unit !== entry.unit) return fail(`unit "${claim.unit}" does not match metric unit "${entry.unit}"`, entry.value);
    actual = entry.value;
  } else {
    if (entry.status !== 200) return fail(`API call ${entry.id} failed (HTTP ${entry.status}), so it cannot back a claim`);
    if (!claim.source.path) return fail(`API source ${entry.id} needs a JSON path`);
    actual = resolvePath(entry.response, claim.source.path);
    if (actual === undefined || actual === null) return fail(`path "${claim.source.path}" not found or null in ${entry.id}`, actual ?? null);
    if (typeof actual === "object") return fail(`path "${claim.source.path}" in ${entry.id} points at an object, not a value`, "[object]");
  }

  if (claim.unit === "text") {
    const norm = (v: unknown) => String(v).trim().toLowerCase();
    return norm(claim.value) === norm(actual)
      ? { ...base, status: "pass", actual }
      : fail(`stated "${claim.value}" but source says "${String(actual)}"`, actual);
  }

  const s = toNumber(claim.value);
  const a = toNumber(actual);
  if (s === null) return fail(`value "${claim.value}" is not a number but unit is "${claim.unit}"`, actual);
  if (a === null) return fail(`source value "${String(actual)}" is not numeric`, actual);
  const r = withinRounding(s, a);
  return r.ok ? { ...base, status: "pass", actual: a } : fail(r.reason!, a);
}

// ---------- prose checks ----------

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g;

// Digits that are part of fixed phrases, not figures.
const ALLOWED_PHRASES = [
  /\btop[\s-]?(5|10|20|40)\b/gi,
  /\b(1|6|24)[\s-]?(h|hr|hrs|hour|hours)\b/gi,
  /\b(7|30)[\s-]?(d|day|days)\b/gi,
];

export function findUnbackedNumbers(prose: string): string[] {
  let text = prose.replace(PLACEHOLDER, " ");
  for (const re of ALLOWED_PHRASES) text = text.replace(re, " ");
  const hits: string[] = [];
  const re = /[^\s]*\d[^\s]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) hits.push(m[0]);
  return hits;
}

export function verifyMemo(memo: Memo, ledger: Ledger): VerificationReport {
  const failures: string[] = [];
  const claimChecks = memo.claims.map((c) => checkClaim(c, ledger));
  const byId = new Map(claimChecks.map((c) => [c.id, c]));

  // Duplicate claim ids are ambiguous, so they fail.
  const seen = new Set<string>();
  for (const c of memo.claims) {
    if (seen.has(c.id)) failures.push(`Claim id ${c.id} is used more than once.`);
    seen.add(c.id);
  }

  for (const c of claimChecks) if (c.status === "fail") failures.push(`Claim ${c.id}: ${c.reason}`);

  const proseIssues: ProseIssue[] = [];
  for (const key of SECTION_KEYS) {
    const n = memo.sections.filter((s) => s.key === key).length;
    if (n === 0) proseIssues.push({ section: key, kind: "missing_section", detail: `Section "${key}" is missing.` });
    if (n > 1) proseIssues.push({ section: key, kind: "duplicate_section", detail: `Section "${key}" appears ${n} times.` });
  }

  for (const s of memo.sections) {
    for (const m of s.prose.matchAll(PLACEHOLDER)) {
      const check = byId.get(m[1]);
      if (!check) proseIssues.push({ section: s.key, kind: "unknown_placeholder", detail: `{{${m[1]}}} does not match any claim.` });
      else if (check.status === "fail") proseIssues.push({ section: s.key, kind: "uses_failed_claim", detail: `{{${m[1]}}} uses a claim that failed verification.` });
    }
    for (const hit of findUnbackedNumbers(s.prose)) {
      proseIssues.push({ section: s.key, kind: "unbacked_number", detail: `"${hit}" is a figure in the prose that is not a claim placeholder.` });
    }
  }
  for (const p of proseIssues) if (p.kind !== "uses_failed_claim") failures.push(`Section ${p.section}: ${p.detail}`);

  return {
    passed: failures.length === 0,
    claimChecks,
    proseIssues,
    failures,
    checkedAt: new Date().toISOString(),
  };
}
