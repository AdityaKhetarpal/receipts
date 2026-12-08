// The agent loop: collect -> compute -> write -> verify -> (retry up to 2x).
// A memo is only ever labelled "verified" if the deterministic verifier passed.

import { PublicKey } from "@solana/web3.js";
import { collect } from "./collect";
import { Ledger, type LedgerEntry } from "./ledger";
import { CLAUDE_MODEL, GEMINI_MODEL, GROQ_MODEL, generateWithClaude, generateWithGemini, generateWithGroq } from "./memo";
import type { Memo } from "./memo-schema";
import { computeMetrics } from "./metrics";
import { templateMemo } from "./template-writer";
import { verifyMemo, type VerificationReport } from "./verifier";

export const MAX_RETRIES = 2;

export type Writer = "gemini" | "groq" | "claude" | "template";

/** MEMO_WRITER picks the writer; otherwise the first available key wins, and with no key the template writer runs. */
export function memoWriter(): Writer {
  const w = process.env.MEMO_WRITER;
  if (w === "gemini" || w === "groq" || w === "claude" || w === "template") return w;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GROQ_API_KEY) return "groq";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return "template";
}

/**
 * The writers tried in order. If the chosen model errors (busy, rate limit, bad JSON), the next one
 * takes over: Groq's free tier backs up Gemini when GROQ_API_KEY is set, and the deterministic
 * template writer is always last, so a paid run always ends with a memo that went through the verifier.
 */
export function writerChain(first: Writer = memoWriter()): Writer[] {
  const chain: Writer[] = [first];
  if (first !== "template" && first !== "groq" && process.env.GROQ_API_KEY) chain.push("groq");
  if (first !== "template") chain.push("template");
  return chain;
}

const writerLabel = (w: Writer) =>
  w === "gemini" ? GEMINI_MODEL : w === "groq" ? GROQ_MODEL : w === "claude" ? CLAUDE_MODEL : "template writer (no LLM)";

async function write(w: Writer, ledger: Ledger, failures: string[]): Promise<{ memo: Memo; model: string }> {
  if (w === "gemini") return generateWithGemini(ledger, failures);
  if (w === "groq") return generateWithGroq(ledger, failures);
  if (w === "claude") return generateWithClaude(ledger, failures);
  return { memo: templateMemo(ledger), model: writerLabel("template") };
}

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

  const chain = writerChain();
  let current = 0; // index into chain
  const failed: string[] = []; // labels of writers that errored
  let model = writerLabel(chain[0]);
  const attempts: Attempt[] = [];
  let failures: string[] = [];
  for (let i = 0; i <= MAX_RETRIES; i++) {
    step(i === 0
      ? `Writing the memo from the ledger (${writerLabel(chain[current])})`
      : `Rewriting the memo to fix ${failures.length} verifier failure(s)`);
    let memo: Memo | undefined;
    // An error is not a failed draft: move down the chain and try the same draft again.
    while (!memo) {
      try {
        const out = await write(chain[current], ledger, failures);
        memo = out.memo;
        model = out.model;
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        failed.push(writerLabel(chain[current]));
        current += 1;
        step(`${failed[failed.length - 1]} failed (${why.slice(0, 120)}); using ${writerLabel(chain[current])} instead`);
      }
    }
    step("Verifying every figure against the ledger");
    const report = verifyMemo(memo, ledger);
    attempts.push({ attempt: i + 1, memo, report });
    emit({ type: "attempt", attempt: i + 1, passed: report.passed, failures: report.failures });
    if (report.passed || chain[current] === "template") break; // the template writer is deterministic: a retry would repeat itself
    failures = report.failures;
  }

  const final = attempts[attempts.length - 1];
  const bundle: ReceiptBundle = {
    version: 1,
    address,
    status: final.report.passed ? "verified" : "unverified",
    createdAt: new Date().toISOString(),
    model: failed.length ? `${model} (fallback after ${failed.join(", ")} error)` : model,
    payment,
    ledger: ledger.entries,
    memo: final.memo,
    report: final.report,
    attempts: attempts.map((a) => ({ attempt: a.attempt, failures: a.report.failures })),
  };
  emit({ type: "done", bundle });
  return bundle;
}
