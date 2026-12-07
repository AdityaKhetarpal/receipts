"use client";

// Renders a finished memo. The verifier runs again right here in the browser
// on every render, so the "Tamper" button shows the check working live.

import { Fragment, useMemo, useState } from "react";
import { Ledger, type ApiEntry, type LedgerEntry } from "@/lib/ledger";
import { SECTION_KEYS, SECTION_TITLES, type Claim, type Memo } from "@/lib/memo-schema";
import { verifyMemo } from "@/lib/verifier";
import { formatValue, shortAddr } from "@/lib/format";
import type { ReceiptBundle } from "@/lib/run";

const RATING: Record<Memo["verdict"]["rating"], string> = {
  lower_risk: "Lower risk",
  moderate_risk: "Moderate risk",
  higher_risk: "Higher risk",
  insufficient_data: "Insufficient data",
};

function tamper(memo: Memo): { memo: Memo; claimId: string | null } {
  const target = memo.claims.find((c) => typeof c.value === "number" && c.value !== 0);
  if (!target) return { memo, claimId: null };
  const bumped = Number(((target.value as number) * 1.25).toPrecision(4));
  return {
    claimId: target.id,
    memo: { ...memo, claims: memo.claims.map((c) => (c.id === target.id ? { ...c, value: bumped } : c)) },
  };
}

function sourceLabel(claim: Claim, ledger: Ledger): string {
  const e = ledger.get(claim.source.ref);
  if (!e) return `${claim.source.ref} (missing)`;
  if (e.kind === "derived") {
    const refs = [...new Set(e.inputs.map((i) => i.ref))];
    const times = refs.map((r) => ledger.api(r)?.timestamp).filter(Boolean) as string[];
    return `Computed in code: ${e.formula}. Inputs from ${refs.join(", ") || "none"}${times.length ? `, fetched ${times[0].replace("T", " ").slice(0, 19)} UTC` : ""}.`;
  }
  return `GET ${e.path} → ${claim.source.path}, fetched ${e.timestamp.replace("T", " ").slice(0, 19)} UTC`;
}

export default function MemoView({ bundle }: { bundle: ReceiptBundle }) {
  const ledger = useMemo(() => new Ledger(bundle.ledger), [bundle]);
  const [memo, setMemo] = useState<Memo>(bundle.memo);
  const [tampered, setTampered] = useState<string | null>(null);
  const report = useMemo(() => verifyMemo(memo, ledger), [memo, ledger]);
  const checks = new Map(report.claimChecks.map((c) => [c.id, c]));

  // Footnote numbers follow first appearance in the prose.
  const order: string[] = [];
  for (const key of SECTION_KEYS) {
    const s = memo.sections.find((x) => x.key === key);
    for (const m of s?.prose.matchAll(/\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g) ?? []) if (!order.includes(m[1])) order.push(m[1]);
  }
  for (const c of memo.claims) if (!order.includes(c.id)) order.push(c.id);
  const num = (id: string) => order.indexOf(id) + 1;
  const claimById = new Map(memo.claims.map((c) => [c.id, c]));

  const info = ledger.byRole("info")?.response as { data?: { attributes?: { name?: string; symbol?: string } } } | undefined;
  const name = info?.data?.attributes?.name ?? "Token";
  const symbol = info?.data?.attributes?.symbol ?? "";
  const failed = report.claimChecks.filter((c) => c.status === "fail").length + report.proseIssues.length;

  const renderProse = (prose: string) =>
    prose.split(/(\{\{\s*[A-Za-z0-9_-]+\s*\}\})/g).map((part, i) => {
      const m = part.match(/^\{\{\s*([A-Za-z0-9_-]+)\s*\}\}$/);
      if (!m) return <Fragment key={i}>{part}</Fragment>;
      const c = claimById.get(m[1]);
      const ok = checks.get(m[1])?.status === "pass";
      if (!c) return <span key={i} className="text-bad font-mono">[{m[1]}?]</span>;
      return (
        <a key={i} href={`#fn-${c.id}`} className={`font-mono font-semibold whitespace-nowrap ${ok ? "" : "text-bad underline decoration-wavy"}`}>
          {formatValue(c.value, c.unit)}
          <sup className="text-muted font-normal">[{num(c.id)}]</sup>
        </a>
      );
    });

  const downloadBundle = () => {
    const blob = new Blob([JSON.stringify({ ...bundle, memo }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `receipt-${symbol || "token"}-${bundle.createdAt.slice(0, 10)}.json`;
    a.click();
  };

  return (
    <article className="bg-white border border-rule shadow-sm">
      {/* Verification status: the first thing a reader sees */}
      <div className={`px-6 py-4 text-white flex flex-wrap items-center gap-3 ${report.passed ? "bg-ok" : "bg-bad"}`}>
        <span className="text-lg font-bold tracking-wide">{report.passed ? "✓ VERIFIED" : "✗ NOT VERIFIED"}</span>
        <span className="text-sm opacity-90">
          {report.passed
            ? `All ${memo.claims.length} figures match the logged CoinGecko responses.`
            : `${failed} check(s) failed. Flagged figures are shown in red; do not rely on them.`}
        </span>
        <div className="ml-auto flex gap-2">
          {tampered ? (
            <button onClick={() => { setMemo(bundle.memo); setTampered(null); }} className="bg-white/20 hover:bg-white/30 px-3 py-1 text-sm">
              Undo tamper
            </button>
          ) : (
            <button onClick={() => { const t = tamper(memo); setMemo(t.memo); setTampered(t.claimId); }} className="bg-white/20 hover:bg-white/30 px-3 py-1 text-sm">
              Tamper with a figure
            </button>
          )}
          <button onClick={downloadBundle} className="bg-white/20 hover:bg-white/30 px-3 py-1 text-sm">Download receipt</button>
        </div>
      </div>

      {tampered && (
        <p className="px-6 py-2 text-sm bg-bad/10 text-bad border-b border-rule">
          Tamper test: claim {tampered} was inflated by 25% in your browser. The verifier re-checked it against the ledger and rejected it.
        </p>
      )}
      {!report.passed && (
        <ul className="px-6 py-3 text-sm text-bad border-b border-rule list-disc list-inside space-y-1">
          {report.failures.map((f, i) => <li key={i}>{f}</li>)}
        </ul>
      )}

      <header className="px-6 pt-6 pb-4 border-b border-dashed border-rule">
        <p className="text-xs uppercase tracking-widest text-muted">Due-diligence memo</p>
        <h2 className="text-2xl font-bold">{name} {symbol && <span className="text-muted font-normal">({symbol})</span>}</h2>
        <p className="font-mono text-xs text-muted break-all">{bundle.address}</p>
        <p className="mt-3 inline-block border border-ink px-3 py-1 text-sm font-semibold">
          {RATING[memo.verdict.rating]} · {memo.verdict.confidence} confidence
        </p>
      </header>

      <div className="px-6 py-4 space-y-5">
        {SECTION_KEYS.map((key) => {
          const s = memo.sections.find((x) => x.key === key);
          if (!s) return null;
          return (
            <section key={key}>
              <h3 className="text-xs uppercase tracking-widest text-muted mb-1">{SECTION_TITLES[key]}</h3>
              <p className="leading-relaxed">{renderProse(s.prose)}</p>
              {key === "verdict" && <p className="text-sm text-muted mt-1">Confidence reason: {memo.verdict.confidence_reason}</p>}
            </section>
          );
        })}
      </div>

      <div className="receipt-edge bg-rule" />

      <section className="px-6 py-4 bg-paper/50">
        <h3 className="text-xs uppercase tracking-widest text-muted mb-2">Receipts: where every figure came from</h3>
        <ol className="space-y-2 text-sm">
          {order.map((id) => {
            const c = claimById.get(id);
            if (!c) return null;
            const check = checks.get(id);
            return (
              <li key={id} id={`fn-${id}`} className="grid grid-cols-[2.5rem_1fr] gap-2">
                <span className="font-mono text-muted">[{num(id)}]</span>
                <div>
                  <span className={check?.status === "pass" ? "text-ok" : "text-bad"}>{check?.status === "pass" ? "✓" : "✗"}</span>{" "}
                  <strong>{c.text}</strong>: <span className="font-mono">{String(c.value)}</span>{" "}
                  <span className="text-muted">({c.unit})</span>
                  <div className="text-muted font-mono text-xs break-all">[{c.source.ref}] {sourceLabel(c, ledger)}</div>
                  {check?.status === "fail" && <div className="text-bad text-xs">{check.reason}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <LedgerPanel entries={bundle.ledger} />

      <footer className="px-6 py-3 text-xs text-muted border-t border-rule flex flex-wrap gap-x-4 gap-y-1">
        <span>Data by <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></span>
        <span>Written by {bundle.model}, checked by deterministic code</span>
        <span>Generated {bundle.createdAt.replace("T", " ").slice(0, 19)} UTC</span>
        {bundle.attempts.length > 1 && <span>{bundle.attempts.length} drafts: the verifier rejected {bundle.attempts.length - 1}</span>}
        {bundle.payment && (
          <a className="underline" target="_blank" rel="noreferrer" href={`https://explorer.solana.com/tx/${bundle.payment.signature}?cluster=${bundle.payment.cluster}`}>
            Paid in tx {shortAddr(bundle.payment.signature)}
          </a>
        )}
        <span>Not financial advice.</span>
      </footer>
    </article>
  );
}

function LedgerPanel({ entries }: { entries: LedgerEntry[] }) {
  const api = entries.filter((e): e is ApiEntry => e.kind === "api");
  return (
    <details className="px-6 py-3 border-t border-rule">
      <summary className="cursor-pointer text-sm font-semibold">Ledger: {api.length} CoinGecko calls, {entries.length - api.length} derived metrics</summary>
      <ul className="mt-2 space-y-2 text-xs font-mono">
        {entries.map((e) => (
          <li key={e.id}>
            <details>
              <summary className="cursor-pointer break-all">
                <span className="font-bold">{e.id}</span>{" "}
                {e.kind === "api" ? `GET ${e.path} · HTTP ${e.status} · ${e.timestamp}` : `${e.formula} = ${e.value ?? "null"} (${e.unit})`}
              </summary>
              <pre className="mt-1 p-2 bg-paper overflow-x-auto max-h-64">
                {JSON.stringify(e.kind === "api" ? e.response : e, null, 2).slice(0, 6000)}
              </pre>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}
