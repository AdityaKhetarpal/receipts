"use client";

// "Try to break it": six figures from the saved BONK memo, each with its source, checked in
// your browser. "Try to fake a number" raises one by 25% and the same check catches it.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import { formatValue } from "@/lib/format";
import type { Memo } from "@/lib/memo-schema";
import type { ReceiptBundle } from "@/lib/run";
import { fakeOne } from "./answers";

const SHOW = ["Price", "Market cap", "Holder count", "Top-10 holder share", "Total DEX liquidity", "Thirty-day price change"];

export default function ProofTable() {
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [faked, setFaked] = useState<{ memo: Memo; label: string } | null>(null);
  useEffect(() => {
    fetch("/examples/bonk.json").then((r) => r.json()).then(setBundle).catch(() => {});
  }, []);

  const view = useMemo(() => {
    if (!bundle) return null;
    const ledger = new Ledger(bundle.ledger);
    const memo = faked?.memo ?? bundle.memo;
    const report = verifyMemo(memo, ledger);
    const status = new Map(report.claimChecks.map((c) => [c.id, c.status]));
    const rows = SHOW.map((t) => memo.claims.find((c) => c.text === t)).filter((c): c is Memo["claims"][number] => !!c);
    const passed = report.claimChecks.filter((c) => c.status === "pass").length;
    return { ledger, memo, report, status, rows, passed };
  }, [bundle, faked]);

  const fake = () => {
    if (!view || !bundle) return;
    const target = view.rows.find((c) => c.text === "Holder count")?.id;
    const r = fakeOne(bundle.memo, target);
    if (r.claimId) setFaked({ memo: r.memo, label: r.label ?? "one figure" });
  };

  const src = (ref: string, path?: string) => {
    if (!view) return "";
    const e = view.ledger.get(ref);
    if (!e) return "missing";
    return e.kind === "derived" ? "calculated in code" : `CoinGecko · ${(path ?? "").split(".").slice(-2).join(".")}`;
  };

  return (
    <div className="grid lg:grid-cols-[minmax(0,.9fr)_minmax(0,1fr)] gap-10 items-center">
      <div>
        <p className="text-sm font-semibold text-acc">Try to break it</p>
        <h2 className="mt-2 text-3xl sm:text-[46px] font-bold tracking-[-0.04em] leading-[1.05]">Don&apos;t take our word for it. Try to break it.</h2>
        <p className="mt-4 text-lg text-muted leading-relaxed max-w-[520px]">
          Press the button and one figure is raised by 25% in your browser. The check compares it with its saved CoinGecko source and catches it straight away. Every memo also has a proof file you can re-check offline.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {faked
            ? <button onClick={() => setFaked(null)} className="btn">Put it back</button>
            : <button onClick={fake} disabled={!view} className="btn">Try to fake a number</button>}
          <Link href="/e/bonk" className="btn-ghost">Open the full memo</Link>
        </div>
        {faked && (
          <p className="mt-4 rounded-xl bg-bad-bg text-bad px-4 py-3 text-sm max-w-[520px]" role="status">
            You raised <strong>{faked.label}</strong> by 25%. The check compared it with the saved CoinGecko data and caught it.
          </p>
        )}
      </div>

      <div className={`card p-5 sm:p-6 transition-shadow ${faked ? "shadow-[inset_0_0_0_2px_var(--bad)]" : ""}`} aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">Bonk (BONK) memo</p>
          {view && (
            <span className={`tag ${view.report.passed ? "tag-ok" : "tag-bad"}`}>
              {view.report.passed ? "✓ Verified" : "✗ Not verified"} · {view.passed} of {view.memo.claims.length}
            </span>
          )}
        </div>
        <table className="mt-4 w-full text-sm">
          <caption className="sr-only">Six figures from the saved BONK memo with their sources</caption>
          <thead className="sr-only"><tr><th>Figure</th><th>Value</th><th>Source</th><th>Check</th></tr></thead>
          <tbody>
            {view?.rows.map((c) => {
              const ok = view.status.get(c.id) === "pass";
              return (
                <tr key={c.id} className={`border-t border-line ${ok ? "" : "bg-bad-bg"}`}>
                  <td className="py-2.5 pr-2 pl-1">{c.text}</td>
                  <td className={`py-2.5 pr-2 font-mono font-semibold whitespace-nowrap ${ok ? "" : "text-bad"}`}>{formatValue(c.value, c.unit)}</td>
                  <td className="py-2.5 pr-2 text-muted text-xs hidden sm:table-cell">{src(c.source.ref, c.source.path)}</td>
                  <td className={`py-2.5 pr-1 text-right font-bold ${ok ? "text-ok" : "text-bad"}`}>
                    <span aria-hidden>{ok ? "✓" : "✗"}</span><span className="sr-only">{ok ? "matches" : "doesn't match"}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">
          {faked ? "One figure no longer matches its saved CoinGecko source." : "Every figure matches its saved CoinGecko source."} Data by CoinGecko API.
        </p>
      </div>
    </div>
  );
}
