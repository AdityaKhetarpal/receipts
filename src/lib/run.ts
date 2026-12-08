// The agent loop: collect -> compute -> write -> verify -> (retry up to 2x).
// A memo is only ever labelled "verified" if the deterministic verifier passed.

import { PublicKey } from "@solana/web3.js";
import { collect } from "./collect";
import { Ledger, type LedgerEntry } from "./ledger";
import { CLAUDE_MODEL, GEMINI_MODEL, generateWithClaude, generateWithGemini } from "./memo";
import type { Memo } from "./memo-schema";
import { computeMetrics } from "./metrics";
import { templateMemo } from "./template-writer";
import { verifyMemo, type VerificationReport } from "./verifier";

export const MAX_RETRIES = 2;

export type Writer = "gemini" | "claude" | "template";

/** MEMO_WRITER picks the writer; otherwise the first available key wins, and with no key the template writer runs. */
export function memoWriter(): Writer {
  const w = process.env.MEMO_WRITER;
  if (w === "gemini" || w === "claude" || w === "template") return w;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return "template";
}

const writerLabel = (w: Writer) => (w === "gemini" ? GEMINI_MODEL : w === "claude" ? CLAUDE_MODEL : "template writer (no LLM)");

export interface Attempt {
  attempt: number;
  memo: Memo;
  report: VerificationReport;
}

export interface ReceiptBundle {
  version: 1;
  address: string;
  status: "verified" | "unverified";
  createdAt: string;
  model: string;
  payment?: { signature: string; cluster: string } | null;
  ledger: LedgerEntry[];
  memo: Memo;
  report: VerificationReport;
  attempts: { attempt: number; failures: string[] }[];
}

export type RunEvent =
  | { type: "step"; message: string }
  | { type: "attempt"; attempt: number; passed: boolean; failures: string[] }
  | { type: "done"; bundle: ReceiptBundle }
  | { type: "error"; message: string };

export function isSolanaAddress(a: string): boolean {
  try {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && new PublicKey(a).toBase58() === a;
  } catch {
    return false;
  }
}

export async function runReceipts(
  address: string,
  emit: (e: RunEvent) => void = () => {},
  payment: ReceiptBundle["payment"] = null,
): Promise<ReceiptBundle> {
  if (!isSolanaAddress(address)) throw new Error("That is not a valid Solana token address.");
  const step = (message: string) => emit({ type: "step", message });

  const ledger = new Ledger();
  await collect(ledger, address, step);
  step(`Logged ${ledger.entries.length} CoinGecko responses to the ledger`);

  computeMetrics(ledger);
  const derivedCount = ledger.entries.filter((e) => e.kind === "derived").length;
  step(`Computed ${derivedCount} derived metrics in code`);

  const writer = memoWriter();
  const attempts: Attempt[] = [];
  let failures: string[] = [];
  let fellBack = false;
  for (let i = 0; i <= MAX_RETRIES; i++) {
    step(i === 0
      ? `Writing the memo from the ledger (${writerLabel(writer)})`
      : `Rewriting the memo to fix ${failures.length} verifier failure(s)`);
    let memo: Memo;
    try {
      memo =
        writer === "gemini" ? (await generateWithGemini(ledger, failures)).memo
        : writer === "claude" ? (await generateWithClaude(ledger, failures)).memo
        : templateMemo(ledger);
    } catch (err) {
      // Any model error (rate limit, outage, bad JSON) falls back to the deterministic
      // template writer, so a paid run always ends with a memo that went through the verifier.
      const why = err instanceof Error ? err.message : String(err);
      step(`${writerLabel(writer)} failed (${why.slice(0, 120)}); using the template writer instead`);
      fellBack = true;
      memo = templateMemo(ledger);
    }
    step("Verifying every figure against the ledger");
    const report = verifyMemo(memo, ledger);
    attempts.push({ attempt: i + 1, memo, report });
    emit({ type: "attempt", attempt: i + 1, passed: report.passed, failures: report.failures });
    if (report.passed || writer === "template" || fellBack) break; // the template writer is deterministic: a retry would repeat itself
    failures = report.failures;
  }

  const final = attempts[attempts.length - 1];
  const bundle: ReceiptBundle = {
    version: 1,
    address,
    status: final.report.passed ? "verified" : "unverified",
    createdAt: new Date().toISOString(),
    model: fellBack ? `${writerLabel("template")} (fallback after ${writerLabel(writer)} error)` : writerLabel(writer),
    payment,
    ledger: ledger.entries,
    memo: final.memo,
    report: final.report,
    attempts: attempts.map((a) => ({ attempt: a.attempt, failures: a.report.failures })),
  };
  emit({ type: "done", bundle });
  return bundle;
}
