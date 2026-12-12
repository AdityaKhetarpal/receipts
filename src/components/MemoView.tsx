"use client";

// Renders a finished memo. The check runs again right here in the browser on every render,
// so "Try to fake a number" shows it catching a changed figure, live.

import { Fragment, useMemo, useState } from "react";
import { Ledger, type ApiEntry, type LedgerEntry } from "@/lib/ledger";
import { SECTION_KEYS, SECTION_TITLES, type Claim, type Memo } from "@/lib/memo-schema";
import { verifyMemo } from "@/lib/verifier";
import { formatValue, shortAddr } from "@/lib/format";
import type { ReceiptBundle } from "@/lib/run";
import { RATING, fakeOne, sixAnswers } from "./answers";
import TokenLogo from "./TokenLogo";

const utc = (iso: string) => `${iso.replace("T", " ").slice(0, 16)} UTC`;

// What each saved CoinGecko answer is, in a visitor's words (instead of its id in the data log).
const ROLE_NAME: Record<string, string> = {
  token: "token data", info: "token info", top_holders: "top holders", holders_chart: "holder chart",
  pools: "liquidity pools", ohlcv_day: "daily price history", comparables: "similar tokens",
};
const roleName = (role?: string) => (role ? ROLE_NAME[role] ?? (role.startsWith("category_pools") ? "category pools" : role.replace(/_/g, " ")) : "");

function source(claim: Claim, ledger: Ledger): { kind: "CoinGecko" | "Calculated in code" | "Missing"; detail: string } {
  const e = ledger.get(claim.source.ref);
  if (!e) return { kind: "Missing", detail: "The source for this figure isn't in the saved data." };
  if (e.kind === "derived") {
    const refs = [...new Set(e.inputs.map((i) => i.ref))];
    const t = refs.map((r) => ledger.api(r)?.timestamp).find(Boolean);
    const from = refs.map((r) => roleName(ledger.api(r)?.role)).filter(Boolean).join(" and ");
    return { kind: "Calculated in code", detail: `${e.formula}, from CoinGecko ${from || "data"}${t ? `, fetched ${utc(t)}` : ""}` };
  }
  return { kind: "CoinGecko", detail: `GET ${e.path} → ${claim.source.path}, fetched ${utc(e.timestamp)}` };
}

/** The memo's writer in plain words, from the model label the run saved. */
export function writerName(model: string): string {
  const backup = /fallback after/i.test(model);
  if (/template/i.test(model)) return backup ? "a fixed template (the AI writers were busy)" : "a fixed template";
  if (/gpt-oss|groq/i.test(model)) return "Groq's free AI model (Gemini was busy)";
  if (/gemini/i.test(model)) return "Gemini";
  if (/claude/i.test(model)) return "Claude";
  return model;
}

const TONE = { ok: "tag-ok", warn: "tag-warn", bad: "tag-bad", mute: "tag-mute" } as const;

export default function MemoView({ bundle }: { bundle: ReceiptBundle }) {
  const ledger = useMemo(() => new Ledger(bundle.ledger), [bundle]);
  const [memo, setMemo] = useState<Memo>(bundle.memo);
  const [faked, setFaked] = useState<string | null>(null);
  const report = useMemo(() => verifyMemo(memo, ledger), [memo, ledger]);
  const checks = new Map(report.claimChecks.map((c) => [c.id, c]));
  const answers = useMemo(() => sixAnswers(memo, ledger, report), [memo, ledger, report]);

  // Footnote numbers follow first appearance in the prose.
  const order: string[] = [];
  for (const key of SECTION_KEYS) {
    const s = memo.sections.find((x) => x.key === key);
    for (const m of s?.prose.matchAll(/\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g) ?? []) if (!order.includes(m[1])) order.push(m[1]);
  }
  for (const c of memo.claims) if (!order.includes(c.id)) order.push(c.id);
  const num = (id: string) => order.indexOf(id) + 1;
  const claimById = new Map(memo.claims.map((c) => [c.id, c]));

  const info = ledger.byRole("info")?.response as { data?: { attributes?: { name?: string; symbol?: string; image_url?: string } } } | undefined;
  const tokenData = ledger.byRole("token")?.response as { data?: { attributes?: { image_url?: string } } } | undefined;
  const rawLogo = info?.data?.attributes?.image_url ?? tokenData?.data?.attributes?.image_url;
  // Only CoinGecko's own image hosts; GeckoTerminal answers "missing.png" when a token has no logo.
  const logo = rawLogo && /^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//.test(rawLogo) && !rawLogo.includes("missing") ? rawLogo : undefined;
  const name = info?.data?.attributes?.name ?? "Token";
  const symbol = (info?.data?.attributes?.symbol ?? "").toUpperCase();
  const failed = report.claimChecks.filter((c) => c.status === "fail").length + report.proseIssues.length;
  const rating = RATING[memo.verdict.rating];
  const firstDraftMisses = bundle.attempts.length > 1 ? bundle.attempts[0].failures.length : 0;
  const writer = writerName(bundle.model);

  const renderProse = (prose: string) =>
    prose.split(/(\{\{\s*[A-Za-z0-9_-]+\s*\}\})/g).map((part, i) => {
      const m = part.match(/^\{\{\s*([A-Za-z0-9_-]+)\s*\}\}$/);
      if (!m) return <Fragment key={i}>{part}</Fragment>;
      const c = claimById.get(m[1]);
      if (!c) return <span key={i} className="text-bad font-semibold">[missing figure]</span>;
      const ok = checks.get(m[1])?.status === "pass";
      return (
        <a key={i} href={`#fn-${c.id}`} title={`Source ${num(c.id)}: ${source(c, ledger).detail}`}
          className={`font-semibold whitespace-nowrap rounded-md px-1 -mx-0.5 no-underline transition-colors ${ok ? "bg-ok-bg text-ok hover:bg-mint" : "bg-bad-bg text-bad underline decoration-wavy"}`}>
          {formatValue(c.value, c.unit)}<sup className="font-normal ml-0.5">{num(c.id)}</sup>
        </a>
      );
    });

  // The proof file: the full saved data, for the offline re-check.
  const downloadProof = () => {
    const blob = new Blob([JSON.stringify({ ...bundle, memo }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `proof-of-post-${symbol || "token"}-${bundle.createdAt.slice(0, 10)}.json`;
    a.click();
  };

  // The memo as a PDF with a Verified stamp: what most people want to keep or share.
  const [pdfBusy, setPdfBusy] = useState(false);
  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { memoPdf } = await import("@/lib/memo-pdf");
      const figures = order.map((id) => claimById.get(id)).filter((c): c is Claim => !!c).map((c) => {
        const src = source(c, ledger);
        return { n: num(c.id), label: c.text, value: formatValue(c.value, c.unit), source: src.kind === "CoinGecko" ? `CoinGecko: ${c.source.path.split(".").slice(-2).join(".").replace(/^attributes\./, "")}` : src.kind === "Missing" ? "Missing source" : "Calculated in code", ok: checks.get(c.id)?.status === "pass" };
      });
      const blob = await memoPdf({
        name, symbol, address: bundle.address, createdAt: bundle.createdAt,
        passed: report.passed, total: memo.claims.length, failed,
        rating: rating.label, tone: rating.tone, confidence: memo.verdict.confidence, reason: memo.verdict.confidence_reason,
        answers: answers.map((a) => ({ question: a.question, answer: a.answer, source: a.source })),
        figures, writer, payment: bundle.payment?.signature, url: window.location.href.split("#")[0],
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `proof-of-post-${symbol || "token"}-${bundle.createdAt.slice(0, 10)}.pdf`;
      a.click();
    } finally {
      setPdfBusy(false);
    }
  };

  const fake = () => {
    const prefer = answers.find((a) => a.key === "holders" && a.claimId)?.claimId;
    const r = fakeOne(memo, prefer);
    if (r.claimId) { setMemo(r.memo); setFaked(r.label ?? "one figure"); }
  };

  return (
    <div className="space-y-4">
      {/* The live check result and the controls that test it */}
      <div className={`card p-4 sm:p-5 flex flex-wrap items-center gap-4 ${report.passed ? "" : "shadow-[inset_0_0_0_1.5px_var(--bad)]"}`} aria-live="polite">
        {report.passed
          ? <span className="tick size-9!" aria-hidden />
          : <span className="grid place-items-center size-9 rounded-full bg-bad text-white font-bold" aria-hidden>✗</span>}
        <div className="min-w-0 flex-1 basis-60">
          <p className={`font-semibold ${report.passed ? "" : "text-bad"}`}>{report.passed ? "Verified." : "Not verified."}</p>
          <p className="text-sm text-muted">
            {report.passed
              ? `All ${memo.claims.length} figures match CoinGecko's data. Checked again in your browser just now.`
              : `${failed} ${failed === 1 ? "figure doesn't" : "figures don't"} match CoinGecko's data. They're marked in red: don't rely on them.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {faked
            ? <button onClick={() => { setMemo(bundle.memo); setFaked(null); }} className="btn-ghost">Undo the fake</button>
            : <button onClick={fake} className="btn-ghost">Try to fake a number</button>}
          <button onClick={downloadPdf} disabled={pdfBusy} className="btn">{pdfBusy ? <><span className="spinner" /> Making the PDF…</> : "Download memo (PDF)"}</button>
          <button onClick={downloadProof} className="btn-ghost" title="The full saved data, for the offline re-check">Proof file (JSON)</button>
        </div>
      </div>

      {faked && (
        <p className="rounded-xl bg-bad-bg text-bad px-4 py-3 text-sm" role="status">
          You raised <strong>{faked}</strong> by 25% in your browser. The check compared it with the saved CoinGecko data and caught it.
        </p>
      )}

      <article className="card overflow-hidden">
        <header className="bg-surface px-5 sm:px-8 pt-6 pb-5">
          <p className="text-sm font-semibold text-acc">Token memo</p>
          <h2 className="mt-1 flex items-center gap-3 text-2xl sm:text-3xl font-bold tracking-tight"><TokenLogo src={logo} symbol={symbol || name} size={36} /><span>{name} {symbol && <span className="text-muted font-medium">({symbol})</span>}</span></h2>
          <p className="font-mono text-xs text-muted break-all mt-1">{bundle.address}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className={`tag ${TONE[rating.tone]}`}>{rating.label}</span>
            <span className="tag tag-mute bg-white!">{memo.verdict.confidence.charAt(0).toUpperCase() + memo.verdict.confidence.slice(1)} confidence</span>
            <span className="text-sm text-muted">Checked {utc(bundle.createdAt)}</span>
          </div>
        </header>

        {/* The six answers, the same ones the home page shows */}
        <section className="px-5 sm:px-8 py-6" aria-label="Six answers">
          <ol className="grid sm:grid-cols-2 gap-2">
            {answers.map((a) => {
              const bad = a.status === "fail";
              return (
                <li key={a.key} className={`grid grid-cols-[24px_1fr] gap-3 items-start rounded-xl px-3.5 py-3 ${bad ? "shadow-[0_0_0_1.5px_var(--bad)]" : "shadow-[0_0_0_1px_var(--line)]"}`}>
                  {bad ? <span className="grid place-items-center size-6 rounded-full bg-bad text-white text-sm font-bold" aria-hidden>✗</span> : a.status === "missing" || /^Unknown|^Not enough/.test(a.answer) ? <span className="grid place-items-center size-6 rounded-full bg-surface text-muted text-sm font-bold shadow-[inset_0_0_0_1px_var(--line-2)]" aria-hidden>?</span> : <span className="tick mt-0.5" aria-hidden />}
                  <div className="min-w-0">
                    <p className="text-sm text-muted font-medium">{a.question}</p>
                    <p className={`font-semibold ${bad ? "text-bad" : ""}`}>{a.answer}</p>
                    <p className="text-xs text-muted mt-0.5">{a.source}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {!report.passed && (
          <ul className="mx-5 sm:mx-8 mb-2 rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad list-disc list-inside space-y-1">
            {report.failures.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        )}

        <div className="px-5 sm:px-8 py-6 space-y-6 border-t border-line">
          {SECTION_KEYS.map((key) => {
            const s = memo.sections.find((x) => x.key === key);
            if (!s) return null;
            return (
              <section key={key} className="grid sm:grid-cols-[160px_1fr] gap-1 sm:gap-6">
                <h3 className="text-sm font-semibold text-acc pt-0.5">{SECTION_TITLES[key]}</h3>
                <div>
                  <p className="leading-7 text-[15.5px]">{renderProse(s.prose)}</p>
                  {key === "verdict" && <p className="text-sm text-muted mt-1">Why this confidence: {memo.verdict.confidence_reason}</p>}
                </div>
              </section>
            );
          })}
        </div>

        <section id="sources" className="px-5 sm:px-8 py-6 border-t border-line scroll-mt-24">
          <h3 className="text-lg font-semibold">Sources: where every figure came from</h3>
          <p className="text-sm text-muted">Tap a figure in the memo to jump to its row.</p>
          <ol className="mt-4 divide-y divide-line">
            {order.map((id) => {
              const c = claimById.get(id);
              if (!c) return null;
              const check = checks.get(id);
              const ok = check?.status === "pass";
              const src = source(c, ledger);
              return (
                <li key={id} id={`fn-${id}`} className="py-3 grid grid-cols-[2rem_1fr] gap-2 scroll-mt-24 target:bg-ok-bg rounded-lg">
                  <span className="text-muted font-mono text-sm pt-0.5">{num(id)}</span>
                  <div className="min-w-0 grid sm:grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                    <p className="min-w-0">
                      <span className={ok ? "text-ok" : "text-bad"} aria-label={ok ? "Matches" : "Doesn't match"}>{ok ? "✓" : "✗"}</span>{" "}
                      <span className="font-medium">{c.text}</span>: <span className="font-semibold">{formatValue(c.value, c.unit)}</span>
                    </p>
                    <span className={`tag justify-self-start ${src.kind === "CoinGecko" ? "tag-ok" : src.kind === "Missing" ? "tag-bad" : "tag-mute"}`}>{src.kind}</span>
                    <p className="sm:col-span-2 font-mono text-xs text-muted break-all">{src.detail}</p>
                    {!ok && check?.reason && <p className="sm:col-span-2 text-sm text-bad">{check.reason}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {firstDraftMisses > 0 && (
          <p className="mx-5 sm:mx-8 mb-6 rounded-xl bg-warn-bg text-warn px-4 py-3 text-sm">
            The first draft had {firstDraftMisses} {firstDraftMisses === 1 ? "figure" : "figures"} that didn&apos;t match CoinGecko&apos;s data, so the agent rewrote it. This is draft {bundle.attempts.length}.
          </p>
        )}

        <DataLog entries={bundle.ledger} />

        <footer className="px-5 sm:px-8 py-4 bg-surface text-xs text-muted flex flex-wrap gap-x-4 gap-y-1">
          <span>Data by <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></span>
          <span>Written by {writer}, every figure checked by code</span>
          {bundle.payment && (
            <a className="underline" target="_blank" rel="noreferrer" href={`https://explorer.solana.com/tx/${bundle.payment.signature}?cluster=${bundle.payment.cluster}`}>
              Paid in transaction {shortAddr(bundle.payment.signature)}
            </a>
          )}
          <span>Not financial advice.</span>
        </footer>
      </article>
    </div>
  );
}

function DataLog({ entries }: { entries: LedgerEntry[] }) {
  const api = entries.filter((e): e is ApiEntry => e.kind === "api");
  return (
    <details className="mx-5 sm:mx-8 mb-6 rounded-xl bg-surface px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold min-h-6">Raw data: {api.length} CoinGecko calls and {entries.length - api.length} calculations</summary>
      <ul className="mt-3 space-y-2 text-xs font-mono">
        {entries.map((e) => (
          <li key={e.id}>
            <details>
              <summary className="cursor-pointer break-all">
                <span className="font-bold">{e.id}</span>{" "}
                {e.kind === "api" ? `GET ${e.path} · HTTP ${e.status} · ${e.timestamp}` : `${e.formula} = ${e.value ?? "null"} (${e.unit})`}
              </summary>
              <pre className="mt-1 p-3 rounded-lg bg-night text-band-fg overflow-x-auto max-h-64">
                {JSON.stringify(e.kind === "api" ? e.response : e, null, 2).slice(0, 6000)}
              </pre>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}
