// Saved memos, a wallet's history, and token watches, on top of store.ts.
//
// Layout (all write-once):
//   memos/<memoId>.json                                   the full bundle (ledger, memo, verifier report)
//   wallets/<payer>/memos/<stamp>__<token>__<kind>__<memoId>.json   one pointer per memo the wallet paid for
//   wallets/<payer>/watches/<stamp>__<token>__<watchId>.json        one pointer per watch
//   watches/<watchId>/meta.json                           what was bought and until when
//   watches/<watchId>/checks/<YYYYMMDD>.json              one file per daily re-check
//
// A paid memo's id is its payment signature. A daily check's id is "check-<watchId>-<YYYYMMDD>".

import { compareBundles, type Changes } from "./changes";
import type { ReceiptBundle } from "./run";
import { getJSON, listPaths, putJSON } from "./store";

export type MemoKind = "memo" | "watch" | "check";

export interface MemoRef {
  memoId: string;
  token: string;
  kind: MemoKind;
  createdAt: string;
}

export interface WatchMeta {
  id: string;
  token: string;
  payer: string | null;
  signature: string;
  firstMemoId: string;
  createdAt: string;
  endsAt: string;
  days: number;
}

export interface WatchCheck {
  date: string; // YYYYMMDD (UTC)
  at: string;
  memoId: string;
  status: ReceiptBundle["status"];
  changes: Changes | null;
}

export const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z"); // 20261208T120645Z
const unstamp = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`;
export const dayKey = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const idOk = (s: string) => /^[A-Za-z0-9-]{8,120}$/.test(s);

export async function loadMemo(memoId: string): Promise<ReceiptBundle | null> {
  if (!idOk(memoId)) return null;
  return getJSON<ReceiptBundle>(`memos/${memoId}.json`);
}

export async function saveMemo(memoId: string, bundle: ReceiptBundle, payer: string | null, kind: MemoKind): Promise<void> {
  await putJSON(`memos/${memoId}.json`, bundle);
  if (payer) await putJSON(`wallets/${payer}/memos/${stamp(bundle.createdAt)}__${bundle.address}__${kind}__${memoId}.json`, {});
}

/** All memos a wallet paid for (including its watches' daily checks), newest first. */
export async function walletMemos(payer: string): Promise<MemoRef[]> {
  const rows = await listPaths(`wallets/${payer}/memos/`);
  return rows
    .map((r) => {
      const [st, token, kind, rest] = r.pathname.split("/").pop()!.split("__");
      return { memoId: rest.replace(/\.json$/, ""), token, kind: kind as MemoKind, createdAt: unstamp(st) };
    })
    .reverse();
}

/** The wallet's most recent earlier memo on the same token, if any. */
export async function previousMemo(payer: string, token: string, beforeMemoId: string, beforeIso: string): Promise<MemoRef | null> {
  const all = await walletMemos(payer);
  return all.find((m) => m.token === token && m.memoId !== beforeMemoId && m.createdAt <= beforeIso) ?? null;
}

/** Compare a memo with the wallet's previous memo on the same token. */
export async function changesSinceLast(payer: string, memoId: string, bundle: ReceiptBundle): Promise<Changes | null> {
  const prev = await previousMemo(payer, bundle.address, memoId, bundle.createdAt);
  if (!prev) return null;
  const old = await loadMemo(prev.memoId);
  return old ? compareBundles(old, bundle, prev.memoId, memoId) : null;
}

// ---------- watches ----------

export async function createWatch(meta: WatchMeta): Promise<void> {
  await putJSON(`watches/${meta.id}/meta.json`, meta);
  if (meta.payer) await putJSON(`wallets/${meta.payer}/watches/${stamp(meta.createdAt)}__${meta.token}__${meta.id}.json`, {});
}

export async function loadWatch(id: string): Promise<{ meta: WatchMeta; checks: WatchCheck[] } | null> {
  if (!idOk(id)) return null;
  const meta = await getJSON<WatchMeta>(`watches/${id}/meta.json`);
  if (!meta) return null;
  const rows = await listPaths(`watches/${id}/checks/`);
  const checks = (await Promise.all(rows.map((r) => getJSON<WatchCheck>(r.pathname)))).filter((c): c is WatchCheck => !!c);
  return { meta, checks: checks.sort((a, b) => a.date.localeCompare(b.date)) };
}

export async function saveCheck(watchId: string, check: WatchCheck): Promise<void> {
  await putJSON(`watches/${watchId}/checks/${check.date}.json`, check);
}

export async function allWatchIds(): Promise<string[]> {
  const rows = await listPaths("watches/");
  return [...new Set(rows.filter((r) => r.pathname.endsWith("/meta.json")).map((r) => r.pathname.split("/")[1]))];
}

export async function walletWatches(payer: string): Promise<{ id: string; token: string; createdAt: string }[]> {
  const rows = await listPaths(`wallets/${payer}/watches/`);
  return rows
    .map((r) => {
      const [st, token, rest] = r.pathname.split("/").pop()!.split("__");
      return { id: rest.replace(/\.json$/, ""), token, createdAt: unstamp(st) };
    })
    .reverse();
}
