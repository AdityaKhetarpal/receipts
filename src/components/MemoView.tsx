"use client";

// Renders a finished memo. The verifier runs again right here in the browser
// on every render, so the "Tamper" button shows the check working live.

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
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
      if (!c) return <span key={i} className="text-paper-bad font-mono">[{m[1]}?]</span>;
      return (
        <a
          key={i}
          href={`#fn-${c.id}`}
          title={`Source [${num(c.id)}]: ${sourceLabel(c, ledger)}`}
          className={`font-mono font-semibold whitespace-nowrap rounded px-1 -mx-0.5 transition-colors ${ok ? "bg-paper-ok/10 hover:bg-paper-ok/20" : "bg-paper-bad/15 text-paper-bad underline decoration-wavy"}`}
        >
          {formatValue(c.value, c.unit)}
          <sup className="text-paper-muted font-normal ml-0.5">[{num(c.id)}]</sup>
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

  const stampRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!stampRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = gsap.fromTo(stampRef.current, { scale: 2, opacity: 0, rotate: -18 }, { scale: 1, opacity: 1, rotate: -6, duration: 0.45, ease: "back.out(2)" });
    return () => { t.kill(); };
  }, [report.passed]);

  const btn = "rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm text-fg hover:border-muted transition-colors";

  return (
    <div className="space-y-4">
      {/* Controls and live verification status sit on the dark surface, above the paper */}
      <div className={`panel p-4 sm:p-5 flex flex-wrap items-center gap-3 ${report.passed ? "border-ok/40" : "border-bad/60"}`}>
        <span className={`grid place-items-center size-9 rounded-full text-lg ${report.passed ? "bg-ok/15 text-ok" : "bg-bad/15 text-bad"}`}>{report.passed ? "✓" : "✗"}</span>
        <div className="min-w-0 flex-1">
          <p className={`font-semibold ${report.passed ? "text-ok" : "text-bad"}`}>{report.passed ? "Verified" : "Not verified"}</p>
          <p className="text-sm text-muted">
            {report.passed
              ? `All ${memo.claims.length} figures match the logged CoinGecko responses. Checked again in your browser just now.`
              : `${failed} check(s) failed. Flagged figures are shown in red; do not rely on them.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tampered ? (
            <button onClick={() => { setMemo(bundle.memo); setTampered(null); }} className={btn}>Undo tamper</button>
          ) : (
            <button onClick={() => { const t = tamper(memo); setMemo(t.memo); setTampered(t.claimId); }} className={btn} title="Change one figure by 25% in your browser and watch the verifier reject it">
              Tamper with a figure
            </button>
          )}
          <button onClick={downloadBundle} className={btn}>Download receipt</button>
        </div>
      </div>

      {tampered && (
        <p className="panel border-bad/50 px-5 py-3 text-sm text-bad" role="status">
          Tamper test: figure {tampered} was inflated by 25% in your browser. The verifier re-checked it against the ledger and rejected it.
        </p>
      )}

      <article className="receipt my-6 rounded-sm shadow-2xl shadow-black/40">
        <header className="px-6 sm:px-10 pt-8 pb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.25em] text-paper-muted">Due-diligence memo</p>
            <h2 className="text-3xl font-bold tracking-tight">{name} {symbol && <span className="text-paper-muted font-normal">({symbol})</span>}</h2>
            <p className="font-mono text-xs text-paper-muted break-all mt-1">{bundle.address}</p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-paper-ink/80 px-3 py-1 text-sm font-semibold">
              {RATING[memo.verdict.rating]} <span className="text-paper-muted font-normal">· {memo.verdict.confidence} confidence</span>
            </p>
          </div>
          <span ref={stampRef} className={`stamp text-lg ${report.passed ? "text-paper-ok" : "text-paper-bad"}`}>
            {report.passed ? "✓ Verified" : "✗ Not verified"}
          </span>
        </header>

        {!report.passed && (
          <ul className="mx-6 sm:mx-10 mb-4 rounded-md bg-paper-bad/10 px-4 py-3 text-sm text-paper-bad list-disc list-inside space-y-1">
            {report.failures.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        )}

        <div className="dash mx-6 sm:mx-10" />
        <div className="px-6 sm:px-10 py-6 space-y-6">
          {SECTION_KEYS.map((key) => {
            const s = memo.sections.find((x) => x.key === key);
            if (!s) return null;
            return (
              <section key={key} className="grid sm:grid-cols-[150px_1fr] gap-1 sm:gap-6">
                <h3 className="text-[11px] uppercase tracking-[0.2em] text-paper-muted pt-1">{SECTION_TITLES[key]}</h3>
                <div>
                  <p className="leading-7 text-[15.5px]">{renderProse(s.prose)}</p>
                  {key === "verdict" && <p className="text-sm text-paper-muted mt-1">Confidence reason: {memo.verdict.confidence_reason}</p>}
                </div>
              </section>
            );
          })}
        </div>

        <div className="dash mx-6 sm:mx-10" />
        <section className="px-6 sm:px-10 py-6">
          <h3 className="text-[11px] uppercase tracking-[0.2em] text-paper-muted mb-3">Receipts: where every figure came from</h3>
          <ol className="space-y-2.5 text-sm">
            {order.map((id) => {
              const c = claimById.get(id);
              if (!c) return null;
              const check = checks.get(id);
              return (
                <li key={id} id={`fn-${id}`} className="grid grid-cols-[2.5rem_1fr] gap-2 scroll-mt-24 target:bg-paper-ok/10 rounded">
                  <span className="font-mono text-paper-muted">[{num(id)}]</span>
                  <div className="min-w-0">
                    <span className={check?.status === "pass" ? "text-paper-ok" : "text-paper-bad"}>{check?.status === "pass" ? "✓" : "✗"}</span>{" "}
                    <strong>{c.text}</strong>: <span className="font-mono">{String(c.value)}</span>{" "}
                    <span className="text-paper-muted">({c.unit})</span>
                    <div className="text-paper-muted font-mono text-xs break-all">[{c.source.ref}] {sourceLabel(c, ledger)}</div>
                    {check?.status === "fail" && <div className="text-paper-bad text-xs">{check.reason}</div>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <LedgerPanel entries={bundle.ledger} />

        <footer className="px-6 sm:px-10 pt-4 pb-8 text-xs text-paper-muted border-t border-dashed border-paper-rule flex flex-wrap gap-x-4 gap-y-1">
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
    </div>
  );
}

function LedgerPanel({ entries }: { entries: LedgerEntry[] }) {
  const api = entries.filter((e): e is ApiEntry => e.kind === "api");
  return (
    <details className="mx-6 sm:mx-10 mb-6 rounded-md border border-paper-rule bg-white/50 px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold">Raw ledger: {api.length} CoinGecko calls, {entries.length - api.length} derived metrics</summary>
      <ul className="mt-3 space-y-2 text-xs font-mono">
        {entries.map((e) => (
          <li key={e.id}>
            <details>
              <summary className="cursor-pointer break-all">
                <span className="font-bold">{e.id}</span>{" "}
                {e.kind === "api" ? `GET ${e.path} · HTTP ${e.status} · ${e.timestamp}` : `${e.formula} = ${e.value ?? "null"} (${e.unit})`}
              </summary>
              <pre className="mt-1 p-2 rounded bg-paper-ink text-paper overflow-x-auto max-h-64">
                {JSON.stringify(e.kind === "api" ? e.response : e, null, 2).slice(0, 6000)}
              </pre>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}
