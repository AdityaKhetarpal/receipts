"use client";

// The hero's right-hand side: a real saved receipt (BONK, from /public/examples), re-verified
// in the browser right now. Nothing here is mocked: the figures, sources and timestamps are
// exactly what the saved run logged.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import { formatValue } from "@/lib/format";
import type { ReceiptBundle } from "@/lib/run";

export default function HeroPreview() {
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/examples/bonk.json").then((r) => r.json()).then(setBundle).catch(() => {});
  }, []);

  const view = useMemo(() => {
    if (!bundle) return null;
    const ledger = new Ledger(bundle.ledger);
    const report = verifyMemo(bundle.memo, ledger);
    const rows = bundle.memo.claims.slice(0, 5).map((c, i) => {
      const e = ledger.get(c.source.ref);
      const src = e?.kind === "api" ? `GET ${e.path.replace("/onchain/networks/solana/tokens/", "…/tokens/")}` : e?.kind === "derived" ? `computed: ${e.name}` : c.source.ref;
      return { n: i + 1, label: c.text, value: formatValue(c.value, c.unit), src, ok: report.claimChecks.find((x) => x.id === c.id)?.status === "pass" };
    });
    return { rows, passed: report.passed, total: bundle.memo.claims.length, at: bundle.createdAt.replace("T", " ").slice(0, 16) };
  }, [bundle]);

  useEffect(() => {
    if (!view || !root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(".pv-row", { opacity: 0, x: -12, stagger: 0.12, duration: 0.5, ease: "power2.out", delay: 0.2 });
      gsap.from(".pv-stamp", { scale: 2.2, opacity: 0, rotate: -20, duration: 0.45, ease: "back.out(2)", delay: 0.2 + view.rows.length * 0.12 + 0.2 });
    }, root);
    return () => ctx.revert();
  }, [view]);

  return (
    <div ref={root} className="relative">
      <div className="absolute -inset-6 rounded-[32px] bg-brand/10 blur-3xl" aria-hidden />
      <Link href="/e/bonk" className="block relative receipt rounded-sm shadow-2xl shadow-black/50 px-6 py-6 rotate-[1.2deg] hover:rotate-0 transition-transform duration-500">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-paper-muted">Due-diligence memo</p>
            <p className="text-xl font-bold">Bonk (BONK)</p>
            <p className="font-mono text-[11px] text-paper-muted">{view ? `Saved run · ${view.at} UTC` : "Loading saved run…"}</p>
          </div>
          {view && (
            <span className={`pv-stamp stamp text-sm ${view.passed ? "text-paper-ok" : "text-paper-bad"}`}>
              {view.passed ? "✓ Verified" : "✗ Failed"}
            </span>
          )}
        </div>
        <div className="dash my-4" />
        <ul className="space-y-3 min-h-[230px]">
          {view?.rows.map((r) => (
            <li key={r.n} className="pv-row">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm">{r.label}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {r.value}<sup className="text-paper-muted font-normal ml-0.5">[{r.n}]</sup>
                </span>
              </div>
              <p className="font-mono text-[10.5px] text-paper-muted truncate">
                <span className={r.ok ? "text-paper-ok" : "text-paper-bad"}>{r.ok ? "✓" : "✗"}</span> [{r.n}] {r.src}
              </p>
            </li>
          ))}
        </ul>
        <div className="dash my-4" />
        <p className="text-xs text-paper-muted">
          {view ? `${view.total} figures, each footnoted to its CoinGecko call. Re-verified in your browser just now.` : " "}
          <span className="block mt-1 font-semibold text-paper-ink">Open the full receipt →</span>
        </p>
      </Link>
    </div>
  );
}
