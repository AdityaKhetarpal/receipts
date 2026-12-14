"use client";

// The hero card: six plain answers from a real saved check, re-checked in your browser.
// Tabs switch between the saved example checks. "Try to fake a number" raises one
// figure by 25% right here, and the same check that guards every paid memo catches it.

import FakeButton from "@/components/FakeButton";
import { useEffect, useMemo, useRef, useState } from "react";
import { fakeOut, proofBar, sharePng, writeIn } from "./fx";
import Link from "next/link";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import type { Memo } from "@/lib/memo-schema";
import type { ReceiptBundle } from "@/lib/run";
import { HERO_SAVED, RATING, SAVED, fakeOne, sixAnswers } from "./answers";
import TokenLogo from "./TokenLogo";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function AnswersCard({ frameHost }: { frameHost?: string } = {}) {
  const [slug, setSlug] = useState<string>("bonk");
  const [bundles, setBundles] = useState<Record<string, ReceiptBundle>>({});
  const [faked, setFaked] = useState<{ memo: Memo; claimId: string; label: string } | null>(null);
  const bundle = bundles[slug];

  useEffect(() => {
    if (bundles[slug]) return;
    let live = true;
    fetch(`/examples/${slug}.json`).then((r) => r.json()).then((b: ReceiptBundle) => { if (live) setBundles((x) => ({ ...x, [slug]: b })); }).catch(() => {});
    return () => { live = false; };
  }, [slug, bundles]);

  const view = useMemo(() => {
    if (!bundle) return null;
    const ledger = new Ledger(bundle.ledger);
    const memo = faked?.memo ?? bundle.memo;
    const report = verifyMemo(memo, ledger);
    return { answers: sixAnswers(memo, ledger, report), report, memo };
  }, [bundle, faked]);

  const meta = SAVED.find((s) => s.slug === slug)!;
  const total = view?.memo.claims.length ?? 0;
  const passed = view?.report.claimChecks.filter((c) => c.status === "pass").length ?? 0;
  const rating = bundle ? RATING[bundle.memo.verdict.rating] : null;

  const choose = (s: string) => { setSlug(s); setFaked(null); };

  // Motion: the proof bar and the "Write" reveal play when the card first comes into view and on every tab switch.
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    const el = root.current;
    if (!el || !bundle) return;
    const play = () => {
      proofBar({ line: el.querySelector<HTMLElement>("[data-proof-line]"), count: el.querySelector<HTMLElement>("[data-proof-count]"), badge: el.querySelector<HTMLElement>("[data-badge]"), total: bundle.memo.claims.length });
      writeIn([...el.querySelectorAll<HTMLElement>("[data-answer]")]);
    };
    if (seen.current) { play(); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.current = true; io.disconnect(); play(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [bundle]);
  useEffect(() => {
    if (!faked || !root.current) return;
    fakeOut(root.current.querySelector<HTMLElement>("[data-bad]"), root.current.querySelector<HTMLElement>("[data-badge]"));
  }, [faked]);
  const share = () => {
    if (!view || !bundle || faked) return;
    sharePng({
      title: `${meta.name} (${meta.label})${rating ? ` · ${rating.label}` : ""}`,
      sub: `Saved check · ${day(bundle.createdAt)} · ${passed} of ${total} figures match CoinGecko`,
      rows: view.answers.map((a) => ({ question: a.question, answer: a.answer, status: a.status })),
      link: `${window.location.host}/e/${slug}`,
      filename: `proof-of-post-${slug}.png`,
    });
  };
  const fake = () => {
    if (!view || !bundle) return;
    const target = view.answers.find((a) => a.claimId && a.key === "holders")?.claimId ?? view.answers.find((a) => a.claimId)?.claimId;
    const r = fakeOne(bundle.memo, target);
    if (r.claimId) setFaked({ memo: r.memo, claimId: r.claimId, label: r.label ?? "one figure" });
  };

  const card = (
    <div ref={root} className="card-soft p-5 sm:p-6">
      <div role="tablist" aria-label="Saved checks" className="token-row mb-4">
        {HERO_SAVED.map((s) => (
          <button key={s.slug} role="tab" aria-selected={slug === s.slug} onClick={() => choose(s.slug)} className="chip shrink-0">
            <TokenLogo src={s.logo} symbol={s.label} size={22} />
            {s.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 text-lg font-semibold"><TokenLogo src={meta.logo} symbol={meta.label} size={26} /><span>{meta.name} ({meta.label}){rating && <> · {rating.label}</>}</span></h2>
          <p className="text-sm text-muted">
            {bundle ? <>Saved check · {day(bundle.createdAt)} · <span data-proof-count className="tabular-nums">{passed}</span> of {total} figures match CoinGecko</> : "Loading the saved check…"}
          </p>
        </div>
        {view && (
          <span data-badge className={`tag ${view.report.passed ? "tag-ok" : "tag-bad"}`} aria-live="polite">
            {view.report.passed ? "✓ Verified" : "✗ Not verified"}
          </span>
        )}
      </div>

      <div className={`proof-line mt-3 ${view && !view.report.passed ? "is-bad" : ""}`} aria-hidden><i data-proof-line /></div>

      <ol className="mt-3 grid gap-2 min-h-[372px]" aria-label="Six answers">
        {view?.answers.map((a) => {
          const bad = a.status === "fail";
          return (
            <li key={a.key} data-bad={bad || undefined} className={`grid grid-cols-[24px_1fr] gap-3 items-center rounded-md bg-white px-3.5 py-3 ${bad ? "shadow-[0_0_0_1.5px_var(--bad)]" : "shadow-[0_0_0_1px_var(--line)]"}`}>
              {bad ? <span className="grid place-items-center size-6 rounded-full bg-bad text-white text-sm font-bold" aria-hidden>✗</span> : a.status === "missing" || /^Unknown|^Not enough/.test(a.answer) ? <span className="grid place-items-center size-6 rounded-full bg-surface text-muted text-sm font-bold shadow-[inset_0_0_0_1px_var(--line-2)]" aria-hidden>?</span> : <span className="tick" aria-hidden />}
              <div className="min-w-0">
                <p className="text-sm text-muted font-medium">{a.question}</p>
                <p data-answer className={`font-semibold ${bad ? "text-bad" : ""}`}>{a.answer}</p>
                {bad && <p className="text-sm text-bad">Doesn&apos;t match CoinGecko&apos;s data, so it&apos;s flagged.</p>}
              </div>
            </li>
          );
        })}
      </ol>

      {faked ? (
        <p className="mt-3 rounded-xl bg-bad-bg text-bad px-4 py-3 text-sm" role="status">
          You raised <strong>{faked.label}</strong> by 25%. The check compared it with the saved CoinGecko data and caught it.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {faked
          ? <button onClick={() => setFaked(null)} className="btn-ghost">Undo the fake</button>
          : <FakeButton onClick={fake} disabled={!view} />}
        <Link href={`/e/${slug}`} className="btn-ghost">Open the full memo →</Link>
        {!faked && <button type="button" onClick={share} disabled={!view} className="btn-ghost">Share as PNG</button>}
      </div>
      <p className="mt-3 text-xs text-muted">Data by CoinGecko API · Checked again in your browser just now</p>
    </div>
  );
  if (!frameHost) return card;
  // A plain browser frame whose address follows the selected token.
  return (
    <div>
      <div className="flex items-center gap-3 px-1 py-3">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" />
        </span>
        <Link href={`/e/${slug}`} className="mx-auto min-w-0 truncate rounded-full bg-white/[.07] px-4 py-1.5 font-mono text-xs text-band-muted hover:text-white">
          {frameHost}/e/{slug}
        </Link>
        <span className="w-[42px]" aria-hidden />
      </div>
      {card}
    </div>
  );
}
