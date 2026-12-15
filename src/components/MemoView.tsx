"use client";

// Renders a finished memo. The check runs again right here in the browser on every render,
// so "Try to fake a number" shows it catching a changed figure, live.

import FakeButton from "@/components/FakeButton";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { fakeOut, proofBar, sharePng, writeIn } from "./fx";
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

// The headline figures shown above the checks, matched by their CoinGecko field.
const HEADLINE = [
  { label: "Price", path: "attributes.price_usd" },
  { label: "Market cap", path: "attributes.market_cap_usd" },
  { label: "24h volume", path: "attributes.volume_usd.h24" },
  { label: "Holders", path: "attributes.holders.count" },
];

const TONE = { ok: "tag-ok", warn: "tag-warn", bad: "tag-bad", mute: "tag-mute" } as const;

export default function MemoView({ bundle }: { bundle: ReceiptBundle }) {
  const ledger = useMemo(() => new Ledger(bundle.ledger), [bundle]);
  const [memo, setMemo] = useState<Memo>(bundle.memo);
  const [faked, setFaked] = useState<string | null>(null);
  const report = useMemo(() => verifyMemo(memo, ledger), [memo, ledger]);
  const checks = new Map(report.claimChecks.map((c) => [c.id, c]));
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    proofBar({ line: el.querySelector<HTMLElement>("[data-proof-line]"), count: el.querySelector<HTMLElement>("[data-proof-count]"), badge: el.querySelector<HTMLElement>("[data-badge]"), total: bundle.memo.claims.length });
    writeIn([...el.querySelectorAll<HTMLElement>("[data-answer]")]);
  }, [bundle]);
  useEffect(() => {
    if (faked && root.current) fakeOut(root.current.querySelector<HTMLElement>("[data-bad]"), root.current.querySelector<HTMLElement>("[data-badge]"));
  }, [faked]);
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
  // A sentence that uses a failed figure is the same problem, not a second one, so it is not counted again.
  const failed = report.claimChecks.filter((c) => c.status === "fail").length + report.proseIssues.filter((p) => p.kind !== "uses_failed_claim").length;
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
        <a key={i} href={`#fn-${c.id}`} onClick={(e) => { e.preventDefault(); showSource(c.id); }} title={`Source ${num(c.id)}: ${source(c, ledger).detail}`}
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

  const share = () => {
    if (faked) return;
    sharePng({
      title: `${name}${symbol ? ` (${symbol})` : ""} · ${rating.label}`,
      sub: `Checked ${utc(bundle.createdAt)} · ${report.claimChecks.filter((c) => c.status === "pass").length} of ${memo.claims.length} figures match CoinGecko`,
      rows: answers.map((a) => ({ question: a.question, answer: a.answer, status: a.status })),
      link: window.location.host + window.location.pathname,
      filename: `proof-of-post-${(symbol || "memo").toLowerCase()}.png`,
    });
  };
  const fake = () => {
    const prefer = answers.find((a) => a.key === "holders" && a.claimId)?.claimId;
    const r = fakeOne(memo, prefer);
    if (r.claimId) { setMemo(r.memo); setFaked(r.label ?? "one figure"); }
  };

  // Open the sources panel and jump to one figure's row. Provenance stays one click away.
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const showSource = (id?: string) => {
    setSourcesOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById(id ? `fn-${id}` : "sources");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (id) history.replaceState(null, "", `#fn-${id}`);
    });
  };
  useEffect(() => {
    if (/^#(fn-|sources)/.test(window.location.hash)) showSource(window.location.hash.startsWith("#fn-") ? window.location.hash.slice(4) : undefined);
  }, []);

  // A few headline figures, each a checked claim, so faking one turns it red here too.
  const headline = HEADLINE.map((h) => ({ ...h, claim: memo.claims.find((c) => c.source.path.endsWith(h.path)) }))
    .filter((h): h is typeof h & { claim: Claim } => !!h.claim);
  const verdictProse = memo.sections.find((x) => x.key === "verdict")?.prose;
  const otherSections = SECTION_KEYS.filter((k) => k !== "verdict").map((k) => memo.sections.find((x) => x.key === k)).filter((x): x is NonNullable<typeof x> => !!x);
  const fromCoinGecko = order.filter((id) => { const c = claimById.get(id); return c && source(c, ledger).kind !== "Calculated in code"; });
  const calculated = order.filter((id) => { const c = claimById.get(id); return c && source(c, ledger).kind === "Calculated in code"; });

  const sourceRow = (id: string) => {
    const c = claimById.get(id);
    if (!c) return null;
    const check = checks.get(id);
    const ok = check?.status === "pass";
    const src = source(c, ledger);
    return (
      <li key={id} id={`fn-${id}`} className="py-2.5 grid grid-cols-[1.75rem_1fr] gap-2 scroll-mt-24 target:bg-ok-bg rounded-lg">
        <span className="text-muted font-mono text-xs pt-1">{num(id)}</span>
        <div className="min-w-0">
          <p className="min-w-0 text-[15px]">
            <span className={ok ? "text-ok" : "text-bad"} aria-label={ok ? "Matches" : "Doesn't match"}>{ok ? "✓" : "✗"}</span>{" "}
            <span className="font-medium">{c.text}</span>: <span className="font-semibold">{formatValue(c.value, c.unit)}</span>
          </p>
          <p className="font-mono text-[11px] text-muted break-all mt-0.5">{src.detail}</p>
          {!ok && check?.reason && <p className="text-sm text-bad">{check.reason}</p>}
        </div>
      </li>
    );
  };

  return (
    <article ref={root} className={`card overflow-hidden ${report.passed ? "" : "shadow-[inset_0_0_0_1.5px_var(--bad)]"}`}>
      {/* 1. Which token, and the verdict */}
      <header className="bg-surface px-5 sm:px-7 pt-5 pb-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h2 className="flex items-center gap-3 text-2xl sm:text-[28px] font-bold tracking-tight min-w-0 flex-1 basis-64">
            <TokenLogo src={logo} symbol={symbol || name} size={36} />
            <span className="min-w-0">{name} {symbol && <span className="text-muted font-medium">({symbol})</span>}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`tag ${TONE[rating.tone]}`}>{rating.label}</span>
            <span className="tag tag-mute bg-white!">{memo.verdict.confidence.charAt(0).toUpperCase() + memo.verdict.confidence.slice(1)} confidence</span>
          </div>
        </div>
        <p className="mt-1.5 text-xs text-muted"><span className="font-mono">{shortAddr(bundle.address)}</span> · Checked {utc(bundle.createdAt)}</p>
      </header>

      {/* 2. Is every number real? The check runs again in the browser on every render. */}
      <div className={`relative px-5 sm:px-7 py-3 flex flex-wrap items-center gap-3 border-y border-line ${report.passed ? "bg-ok-bg/50" : "bg-bad-bg"}`} aria-live="polite">
        <span className={`proof-line absolute inset-x-0 bottom-0 rounded-none! ${report.passed ? "" : "is-bad"}`} aria-hidden><i data-proof-line /></span>
        {report.passed
          ? <span data-badge className="tick" aria-hidden />
          : <span data-badge className="grid place-items-center size-6 rounded-full bg-bad text-white text-sm font-bold" aria-hidden>✗</span>}
        <p className={`text-sm min-w-0 flex-1 basis-0 sm:basis-[420px] ${report.passed ? "" : "text-bad"}`}>
          <strong>{report.passed ? "Verified." : "Not verified."}</strong>{" "}
          {report.passed
            ? <>All <span data-proof-count className="tabular-nums">{memo.claims.length}</span> figures match CoinGecko, re-checked in your browser. <button onClick={() => showSource()} className="underline underline-offset-2 hover:text-fg">See sources</button></>
            : <>{failed} {failed === 1 ? "figure doesn't" : "figures don't"} match CoinGecko. Don&apos;t rely on {failed === 1 ? "it" : "them"}.</>}
        </p>
        <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
          {faked
            ? <button onClick={() => { setMemo(bundle.memo); setFaked(null); }} className="btn-ghost">Undo the fake</button>
            : <FakeButton onClick={fake} align="right" />}
          {!faked && <button type="button" onClick={share} className="btn-ghost flex-1 sm:flex-none">Share as PNG</button>}
          <button onClick={downloadPdf} disabled={pdfBusy} className="btn flex-1 sm:flex-none">{pdfBusy ? <><span className="spinner" /> Making the PDF…</> : "Download PDF"}</button>
        </div>
      </div>

      {faked && (
        <p className="mx-5 sm:mx-7 mt-4 rounded-xl bg-bad-bg text-bad px-4 py-3 text-sm" role="status">
          You raised <strong>{faked}</strong> by 25% in your browser. The check compared it with the saved CoinGecko data and caught it.
        </p>
      )}
      {!report.passed && (
        <ul className="mx-5 sm:mx-7 mt-4 rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad list-disc list-inside space-y-1">
          {report.failures.map((f, i) => <li key={i}>{plainFailure(f)}</li>)}
          {report.proseIssues.filter((p) => p.kind !== "uses_failed_claim").map((p, i) => <li key={`p${i}`}>{p.detail}</li>)}
        </ul>
      )}

      {/* 3. Headline figures: tap one to see where it came from */}
      {headline.length > 0 && (
        <div className="px-5 sm:px-7 pt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {headline.map(({ label, claim }) => {
            const ok = checks.get(claim.id)?.status === "pass";
            return (
              <button key={claim.id} type="button" onClick={() => showSource(claim.id)} title="See where this figure came from"
                className={`text-left rounded-xl px-3.5 py-3 transition-shadow ${ok ? "shadow-[0_0_0_1px_var(--line)] hover:shadow-[0_0_0_1.5px_var(--acc-2)]" : "shadow-[0_0_0_1.5px_var(--bad)]"}`}>
                <span className="block text-xs text-muted font-medium">{label}</span>
                <span className={`block mt-0.5 text-lg font-bold tracking-tight ${ok ? "" : "text-bad"}`}>{formatValue(claim.value, claim.unit)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4. The key checks: six plain answers */}
      <section className="px-5 sm:px-7 py-5" aria-label="Key checks">
        <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {answers.map((a) => {
            const bad = a.status === "fail";
            return (
              <li key={a.key} data-bad={bad || undefined} className={`grid grid-cols-[22px_1fr] gap-2.5 items-start rounded-md px-3 py-2.5 ${bad ? "shadow-[0_0_0_1.5px_var(--bad)]" : "shadow-[0_0_0_1px_var(--line)]"}`}>
                {bad ? <span className="grid place-items-center size-[22px] rounded-full bg-bad text-white text-xs font-bold" aria-hidden>✗</span> : a.status === "missing" || /^Unknown|^Not enough/.test(a.answer) ? <span className="grid place-items-center size-[22px] rounded-full bg-surface text-muted text-xs font-bold shadow-[inset_0_0_0_1px_var(--line-2)]" aria-hidden>?</span> : <span className="tick size-[22px]! mt-0.5" aria-hidden />}
                <div className="min-w-0">
                  <p className="text-xs text-muted font-medium">{a.question}</p>
                  <p data-answer className={`text-[15px] font-semibold leading-snug ${bad ? "text-bad" : ""}`}>{a.answer}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 5. The verdict in words. The rest of the write-up is one tap away. */}
      {verdictProse && (
        <section className="px-5 sm:px-7 pb-5">
          <h3 className="text-sm font-semibold text-acc">Verdict</h3>
          <p className="mt-1 leading-7 text-[15.5px]">{renderProse(verdictProse)}</p>
          <p className="text-sm text-muted mt-1">Why this confidence: {memo.verdict.confidence_reason}</p>
        </section>
      )}

      <div className="border-t border-line">
        {otherSections.length > 0 && (
          <details className="group px-5 sm:px-7 py-3.5 border-b border-line">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
              <span>Read the full memo <span className="font-normal text-muted text-sm">({otherSections.map((x) => SECTION_TITLES[x.key].toLowerCase()).join(", ")})</span></span>
              <span aria-hidden className="text-muted text-xl leading-none group-open:rotate-45 transition-transform">+</span>
            </summary>
            <div className="mt-4 space-y-5">
              {otherSections.map((s) => (
                <section key={s.key} className="grid sm:grid-cols-[150px_1fr] gap-1 sm:gap-6">
                  <h4 className="text-sm font-semibold text-acc pt-0.5">{SECTION_TITLES[s.key]}</h4>
                  <p className="leading-7 text-[15px]">{renderProse(s.prose)}</p>
                </section>
              ))}
            </div>
          </details>
        )}

        <details id="sources" open={sourcesOpen} onToggle={(e) => setSourcesOpen(e.currentTarget.open)} className="group px-5 sm:px-7 py-3.5 scroll-mt-24">
          <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
            <span>Where every figure came from <span className="font-normal text-muted text-sm">({report.passed ? `${memo.claims.length} of ${memo.claims.length} match` : `${failed} don't match`}, {calculated.length} calculated in code)</span></span>
            <span aria-hidden className="text-muted text-xl leading-none group-open:rotate-45 transition-transform">+</span>
          </summary>
          <div className="mt-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">From the CoinGecko API</h4>
            <ol className="mt-1 divide-y divide-line">{fromCoinGecko.map(sourceRow)}</ol>
            {calculated.length > 0 && (
              <>
                <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Calculated in code from that data</h4>
                <ol className="mt-1 divide-y divide-line">{calculated.map(sourceRow)}</ol>
              </>
            )}
            {firstDraftMisses > 0 && (
              <p className="mt-3 rounded-xl bg-warn-bg text-warn px-4 py-2.5 text-sm">
                The first draft had {firstDraftMisses} {firstDraftMisses === 1 ? "figure" : "figures"} that didn&apos;t match, so the agent rewrote it. This is draft {bundle.attempts.length}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button onClick={downloadProof} className="btn-ghost" title="The full saved data, for the offline re-check">Download proof file (JSON)</button>
            </div>
            <DataLog entries={bundle.ledger} />
          </div>
        </details>
      </div>

      <footer className="px-5 sm:px-7 py-3.5 bg-surface text-xs text-muted flex flex-wrap gap-x-4 gap-y-1 border-t border-line">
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
  );
}

function DataLog({ entries }: { entries: LedgerEntry[] }) {
  const api = entries.filter((e): e is ApiEntry => e.kind === "api");
  return (
    <details className="mt-4 rounded-xl bg-surface px-4 py-3">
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

/** Verifier messages in plain words for the page: no claim ids like "c10", no tolerance jargon. */
function plainFailure(f: string): string {
  const m = f.match(/^Claim \w+: stated (\S+) but source is (\S+) \(/);
  if (m) return `The memo says ${m[1]}, but the saved CoinGecko data says ${m[2]}.`;
  return f.replace(/^Claim \w+: /, "");
}
