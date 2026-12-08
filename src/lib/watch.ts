// The daily watch: the agent re-runs the full check on a watched token by itself,
// saves the new memo, and compares it with the previous one to raise flags.
// Called by the daily cron (/api/cron/watch). No user action is involved.

import { compareBundles } from "./changes";
import { createWatch, dayKey, loadMemo, loadWatch, saveCheck, saveMemo, type WatchCheck, type WatchMeta } from "./records";
import { runReceipts, type ReceiptBundle } from "./run";
import { payConfig } from "./solana";

export function newWatchMeta(signature: string, token: string, payer: string | null, firstMemoId: string, createdAt: string): WatchMeta {
  const days = payConfig().watchDays;
  return {
    id: signature, token, payer, signature, firstMemoId, createdAt, days,
    endsAt: new Date(new Date(createdAt).getTime() + days * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export async function startWatch(signature: string, bundle: ReceiptBundle, payer: string | null): Promise<WatchMeta> {
  const meta = newWatchMeta(signature, bundle.address, payer, signature, bundle.createdAt);
  await createWatch(meta);
  return meta;
}

export type CheckOutcome =
  | { id: string; result: "checked"; check: WatchCheck }
  | { id: string; result: "skipped"; reason: string }
  | { id: string; result: "error"; reason: string };

/** Run today's check for one watch, unless it already ran today or the watch has ended. */
export async function runWatchCheck(id: string, now = new Date(), opts: { force?: boolean } = {}): Promise<CheckOutcome> {
  const w = await loadWatch(id);
  if (!w) return { id, result: "skipped", reason: "No such watch." };
  const { meta, checks } = w;
  if (now.toISOString() >= meta.endsAt) return { id, result: "skipped", reason: "Watch has ended." };
  const date = dayKey(now);
  if (!opts.force && dayKey(new Date(meta.createdAt)) === date) return { id, result: "skipped", reason: "Bought today; the first memo is today's check." };
  if (checks.some((c) => c.date === date)) return { id, result: "skipped", reason: "Already checked today." };
  if (checks.length >= meta.days) return { id, result: "skipped", reason: "All daily checks for this watch are done." };

  try {
    const bundle = await runReceipts(meta.token, () => {}, { signature: meta.signature, cluster: payConfig().cluster });
    const memoId = `check-${meta.id}-${date}`;
    await saveMemo(memoId, bundle, meta.payer, "check");
    const prevId = checks.length ? checks[checks.length - 1].memoId : meta.firstMemoId;
    const prev = await loadMemo(prevId);
    const check: WatchCheck = {
      date, at: bundle.createdAt, memoId, status: bundle.status,
      changes: prev ? compareBundles(prev, bundle, prevId, memoId) : null,
    };
    await saveCheck(meta.id, check);
    return { id, result: "checked", check };
  } catch (err) {
    return { id, result: "error", reason: err instanceof Error ? err.message : String(err) };
  }
}
