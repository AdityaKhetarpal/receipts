// The sections of the site, shared by the home page and the topic pages.
// Every figure comes from the saved BONK check (public/examples/bonk.json), computed at build time
// with the same code that checks paid memos.
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import FactCheck, { type FactRow } from "@/components/FactCheck";
import AnswerTiles, { type Tile } from "@/components/AnswerTiles";
import ProofTable from "@/components/ProofTable";
import { SAVED, sixAnswers } from "@/components/answers";
import { EXAMPLES } from "@/lib/examples";

const LIVE = EXAMPLES.filter((e) => !e.saved);
import TokenLogo from "@/components/TokenLogo";
import { Eyebrow } from "@/components/SiteChrome";
import HowTimeline from "@/components/HowTimeline";
import { payConfig } from "@/lib/solana";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import type { ReceiptBundle } from "@/lib/run";
import bonkJson from "../../public/examples/bonk.json";

// Every figure on this page comes from the saved BONK check (public/examples/bonk.json),
// computed at build time with the same code that checks paid memos.
const bonk = bonkJson as unknown as ReceiptBundle;
const bonkLedger = new Ledger(bonk.ledger);
const bonkReport = verifyMemo(bonk.memo, bonkLedger);
const bonkAnswers = sixAnswers(bonk.memo, bonkLedger, bonkReport);
const answer = (key: string) => bonkAnswers.find((a) => a.key === key)?.answer ?? "";
const claimText = (text: string) => {
  const c = bonk.memo.claims.find((x) => x.text === text);
  return c ? c.value : null;
};
const PROOF = {
  passed: bonkReport.claimChecks.filter((c) => c.status === "pass").length,
  total: bonk.memo.claims.length,
  calls: bonk.ledger.filter((e) => e.kind === "api").length,
  computed: bonk.ledger.filter((e) => e.kind === "derived").length,
};
const bonkDay = new Date(bonk.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const holders = claimText("Holder count");
const liqPct = claimText("Liquidity to market cap");
const top10 = claimText("Top-10 holder share");

// Raw figures for the fact-check and the answer tiles, straight from the saved BONK data log.
const derived = (name: string) => {
  const e = bonkLedger.get(`D:${name}`);
  return e && e.kind === "derived" && typeof e.value === "number" ? e.value : null;
};
const num = (v: unknown) => (typeof v === "number" ? v : null);
const T10 = num(top10) ?? derived("top10_holder_share_pct");
const LIQ = num(liqPct) ?? derived("liquidity_to_mcap_ratio");
const PEER = derived("comparables_median_liquidity_to_mcap");
const SPREAD = derived("largest_pool_liquidity_share_pct");
const P7 = derived("price_change_7d_pct");
const P30 = derived("price_change_30d_pct");
const HOLDERS = num(holders);
const pct = (v: number | null, d = 1) => (v === null ? "n/a" : `${v.toFixed(d)}%`);
const signed = (v: number | null) => (v === null ? "n/a" : `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(1)}%`);
const isOff = (key: string) => /^no\b/i.test(answer(key));

const FACTS: FactRow[] = [
  { said: "about a million holders", real: HOLDERS === null ? "n/a" : `${HOLDERS.toLocaleString("en-US")} holders`, source: "CoinGecko",
    verdict: HOLDERS !== null && Math.abs(HOLDERS - 1e6) / 1e6 <= 0.2 ? "Close" : "Wrong" },
  { said: "healthy liquidity", real: LIQ === null ? "n/a" : `${pct(LIQ * 100)} of market cap${PEER !== null ? `, similar tokens ${pct(PEER * 100)}` : ""}`, source: "Calculated in code",
    verdict: LIQ !== null && PEER !== null && LIQ < PEER ? "Wrong" : "Checked" },
  { said: "roughly 40%", real: T10 === null ? "n/a" : `${pct(T10)} in the 10 largest wallets`, source: "Calculated in code",
    verdict: T10 !== null && Math.abs(T10 - 40) <= 5 ? "Close" : "Wrong" },
];

const liqMax = Math.max(LIQ ?? 0, PEER ?? 0) * 1.15 || 1;
const TILES: Tile[] = [
  { q: "Who holds it?", big: pct(T10), caption: "held by the 10 largest wallets", source: "Calculated in code",
    bars: T10 === null ? undefined : [{ label: "10 largest wallets", pct: T10, value: pct(T10), hi: true }, { label: "Everyone else", pct: 100 - T10, value: pct(100 - T10) }] },
  { q: "Can more be made?", big: isOff("mint") ? "No" : "Yes", tone: isOff("mint") ? "ok" : "bad", caption: isOff("mint") ? "No new tokens can be minted." : "New tokens can still be minted.", source: "CoinGecko", off: isOff("mint") },
  { q: "Can wallets be frozen?", big: isOff("freeze") ? "No" : "Yes", tone: isOff("freeze") ? "ok" : "bad", caption: isOff("freeze") ? "No wallet can be frozen." : "Wallets can still be frozen.", source: "CoinGecko", off: isOff("freeze") },
  { q: "Is there enough liquidity?", big: LIQ === null ? "n/a" : pct(LIQ * 100), tone: LIQ !== null && PEER !== null && LIQ < PEER ? "bad" : undefined, caption: "of market cap sits in pools", source: "Calculated in code",
    bars: LIQ === null ? undefined : [{ label: "BONK", pct: (LIQ / liqMax) * 100, value: pct(LIQ * 100), hi: true }, ...(PEER === null ? [] : [{ label: "Similar tokens", pct: (PEER / liqMax) * 100, value: pct(PEER * 100) }])] },
  { q: "How spread out is it?", big: pct(SPREAD), caption: "of liquidity is in the largest pool", source: "Calculated in code",
    bars: SPREAD === null ? undefined : [{ label: "Largest pool", pct: SPREAD, value: pct(SPREAD), hi: true }, { label: "All other pools", pct: 100 - SPREAD, value: pct(100 - SPREAD) }] },
  { q: "How has the price moved?", big: signed(P30), tone: P30 !== null && P30 < 0 ? "bad" : P30 !== null ? "ok" : undefined, caption: "price change over 30 days", source: "Calculated in code",
    pills: [{ label: "7 days", value: signed(P7), bad: (P7 ?? 0) < 0 }, { label: "30 days", value: signed(P30), bad: (P30 ?? 0) < 0 }] },
];


const Tick = ({ children }: { children: React.ReactNode }) => (
  <li className="flex gap-3 items-center"><span className="tick" aria-hidden />{children}</li>
);

async function Prices() {
  await connection();
  const { priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <div className="card p-7 flex flex-col">
        <p className="text-sm font-semibold text-muted">One memo</p>
        <p className="mt-1 text-5xl font-bold tracking-[-0.04em]">{priceUsdc}<span className="ml-1.5 text-xl font-semibold text-muted">USDC</span></p>
        <ul className="mt-6 mb-7 grid gap-3 text-[15px]">
          <Tick>Six key checks and a one-page memo</Tick>
          <Tick>A source for every figure</Tick>
          <Tick>Compared with similar tokens</Tick>
          <Tick>PDF with a Verified stamp</Tick>
        </ul>
        <Link href="/#top" className="mt-auto inline-flex w-full justify-center items-center h-11 rounded-full bg-[#141414] text-white font-semibold text-[15px] hover:bg-[#2c211c] transition-colors">Check a token</Link>
      </div>
      <div className="rounded-[20px] bg-night text-band-fg p-7 on-dark flex flex-col">
        <p className="text-sm font-semibold text-mint">Memo + {watchDays}-day watch</p>
        <p className="mt-1 text-5xl font-bold tracking-[-0.04em]">{watchPriceUsdc}<span className="ml-1.5 text-xl font-semibold text-band-muted">USDC</span></p>
        <ul className="mt-6 mb-7 grid gap-3 text-[15px]">
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Everything in one memo</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Re-checked every day</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Changes flagged for you</li>
        </ul>
        <Link href="/?plan=watch#top" className="mt-auto inline-flex w-full justify-center items-center h-11 rounded-full bg-white text-[#141414] font-semibold text-[15px] hover:bg-[#ffe1cf] transition-colors">Check and watch a token</Link>
      </div>
    </div>
  );
}

const SHORT_NAME: Record<string, string> = { btc: "Bitcoin (cbBTC)", eth: "Ether (Wormhole)", sol: "Solana (wSOL)", tsla: "Tesla xStock", nvda: "NVIDIA xStock" };


const HOW = [
  { n: "01", t: "Fetch", b: `About ${PROOF.calls} CoinGecko calls, each saved with its time.` },
  { n: "02", t: "Calculate", b: "Ratios and comparisons, worked out in code." },
  { n: "03", t: "Write", b: "AI writes the memo but can't type numbers." },
  { n: "04", t: "Check", b: "Code matches every figure to its source." },
];

const DATA = [
  "Token info and security flags", "Price and market cap", "Top holders", "Holder chart",
  "Liquidity pools", "Daily price history", "Similar tokens in the same category",
];

const FAQ = [
  { q: "What is Proof of Post?", a: "A token check for Solana traders. Paste a token address and an agent pulls live CoinGecko data, works out the risks in code, and gives you a one-page memo with a source for every figure." },
  { q: "Why does it exist?", a: "Token numbers get passed around in posts, group chats and chatbot answers with no source, and many are wrong. Here every figure is matched to CoinGecko before you see it, so you can check before you buy." },
  { q: "Does an AI write the memo?", a: "Yes, Gemini (or a backup) writes it, but it can't type numbers. Code fills in and checks every figure." },
  { q: "What if a number doesn't match?", a: "It's rewritten up to twice. If a figure still fails, it's marked in red and the memo says Not verified." },
  { q: "What does \"Try to fake a number\" mean?", a: "It's a test you can run on any memo to see the checker work. Press it and one figure, say the holder count, goes up by 25%, only in your browser. The checker compares every figure with the CoinGecko data saved when the memo was made, finds the one that no longer matches, and marks the memo Not verified with that figure in red. This matters because it shows no one can quietly change a number after the fact, not the AI writer and not us. Nothing is saved: press Undo to put the real figure back." },
  { q: "Can I check it myself?", a: "Yes. Press Try to fake a number on any memo, or download the proof file and re-check it offline." },
  { q: "Is this real money?", a: "Not yet. It runs on Solana devnet with free test USDC." },
  { q: "Is this financial advice?", a: "No. It shows you the data and where it came from." },
];


export const H2 = "text-3xl sm:text-[46px] font-bold tracking-[-0.04em] leading-[1.05]";

export { PROOF, bonkDay, FAQ };

export function WhySection() {
  return (
    <>
    {/* The problem, and what a sourced answer looks like */}
    <section className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)] gap-10 items-center">
      <div>
        <Eyebrow>Why Proof of Post</Eyebrow>
        <h2 className={`mt-2 ${H2}`}>AI sounds sure. Its numbers often aren&apos;t.</h2>
        <p className="mt-4 text-lg text-muted leading-relaxed max-w-[480px]">Here, no number reaches the page until code matches it to its CoinGecko source.</p>
      </div>
      <FactCheck rows={FACTS} />
    </section>
    </>
  );
}

export function WhatSection() {
  return (
    <>
    {/* What you get: the six answers as data, from the saved BONK check */}
    <section id="what" className="bg-night text-white py-20 sm:py-24">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-acc-2">What you get</p>
            <h2 className={`mt-2 ${H2} !text-white`}>Six answers. One page.</h2>
          </div>
          <Link href="/e/bonk" className="text-sm text-band-muted hover:text-white">Shown: the saved BONK check →</Link>
        </div>
        <AnswerTiles tiles={TILES} />
      </div>
    </section>
    </>
  );
}

export function HowSection() {
  return (
    <>
    {/* How each number is checked */}
    <section id="how" className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
        <Eyebrow>How it works</Eyebrow>
        <h2 className={`mt-2 ${H2}`}>Every number is checked before you see it</h2>
        <HowTimeline steps={HOW} />
      </div>
    </section>
    </>
  );
}

export function BreakSection() {
  return (
    <>
    {/* Try to break it */}
    <section id="break" className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24">
      <ProofTable />
    </section>
    </>
  );
}

export function ExamplesSection() {
  return (
    <>
    {/* Saved memos: no wallet needed */}
    <section id="example" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
      <Eyebrow>Examples</Eyebrow>
      <h2 className={`mt-2 ${H2}`}>Open a finished memo</h2>
      <p className="mt-4 text-lg text-muted">Real saved checks: memecoins, majors and tokenized stocks on Solana. Free to open, no wallet needed.</p>
      <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {SAVED.map((s) => (
          <Link key={s.slug} href={`/e/${s.slug}`} className="card p-4 sm:p-5 h-full flex flex-col hover:shadow-[inset_0_0_0_1.5px_var(--acc-2)] transition-shadow">
            <div className="flex items-center gap-3 min-w-0">
              <TokenLogo src={s.logo} symbol={s.label} size={40} className="shrink-0" />
              <div className="min-w-0">
                <p className="font-mono text-sm text-muted">{s.label}</p>
                <p className="text-base sm:text-lg font-semibold leading-tight truncate" title={s.name}>{SHORT_NAME[s.slug] ?? s.name}</p>
              </div>
            </div>
            <p className="mt-auto pt-5 text-[15px] font-semibold text-acc">Open the memo →</p>
          </Link>
        ))}
      </div>

      {/* More tokens: no saved memo yet, so these run a live check (paid) on the home page */}
      <h3 className="mt-14 text-2xl font-semibold tracking-tight">Run a live check</h3>
      <p className="mt-2 text-muted">No saved memo yet. Pick one and get a fresh memo from live CoinGecko data.</p>
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {LIVE.map((e) => (
          <Link key={e.slug} href={`/?token=${e.address}#top`} className="card p-4 sm:p-5 h-full flex flex-col hover:shadow-[inset_0_0_0_1.5px_var(--acc-2)] transition-shadow">
            <div className="flex items-center gap-3 min-w-0">
              <TokenLogo src={e.logo} symbol={e.label} size={40} className="shrink-0" />
              <div className="min-w-0">
                <p className="font-mono text-sm text-muted">{e.label}</p>
                <p className="text-base sm:text-lg font-semibold leading-tight truncate" title={e.name}>{e.name}</p>
              </div>
            </div>
            <p className="mt-auto pt-5 text-[15px] font-semibold text-acc">Run it live →</p>
          </Link>
        ))}
        <div className="rounded-[20px] border border-dashed border-line-2 p-4 sm:p-5 grid place-items-center text-center text-muted font-medium">
          Many more coming soon
        </div>
      </div>
    </section>
    </>
  );
}

export function PricingSection() {
  return (
    <>
    {/* Pricing */}
    <section id="pricing" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24 grid lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] gap-10 items-start">
      <div>
        <Eyebrow>Pricing</Eyebrow>
        <h2 className={`mt-2 ${H2}`}>Pay per memo</h2>
        <p className="mt-4 text-lg text-muted">No account, no subscription. Test USDC on Solana devnet for now.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <span className="chip bg-white">Any Solana wallet</span><span className="chip bg-white">Solana Pay QR</span><span className="chip bg-white">Blink</span>
        </div>
      </div>
      <Suspense fallback={<div className="h-64 rounded-[20px] bg-white animate-pulse" />}><Prices /></Suspense>
    </section>
    </>
  );
}

export function DataSection() {
  return (
    <>
    {/* The data */}
    <section id="data" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
      <Eyebrow>The data</Eyebrow>
      <h2 className={`mt-2 ${H2}`}>Built on CoinGecko&apos;s onchain data</h2>
      <p className="mt-4 text-lg text-muted">Seven kinds of data. Every response saved.</p>
      <ol className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DATA.map((d, i) => (
          <li key={d} className={`card px-4 py-3.5 flex items-center gap-3 ${i === DATA.length - 1 && DATA.length % 2 ? "sm:col-span-2" : ""}`}>
            <span className="grid place-items-center size-7 shrink-0 rounded-lg bg-bg font-mono text-xs font-semibold">{i + 1}</span>
            <span className="font-medium">{d}</span>
          </li>
        ))}
      </ol>
    </section>
    </>
  );
}

export function FaqSection() {
  return (
    <>
    {/* FAQ */}
    <section id="faq" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24 grid lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] gap-10">
      <div>
        <Eyebrow>FAQ</Eyebrow>
        <h2 className={`mt-2 ${H2}`}>Questions</h2>
        <p className="mt-4 text-lg text-muted">Something else? <a className="underline underline-offset-4 hover:text-fg" href="https://github.com/AdityaKhetarpal/receipts/issues" target="_blank" rel="noreferrer">Open an issue on GitHub</a>.</p>
      </div>
      <div>
        {FAQ.map((f) => (
          <details key={f.q} className="group border-t border-line-2 last:border-b py-5">
            <summary className="cursor-pointer list-none flex justify-between gap-6 text-lg font-semibold py-1 [&::-webkit-details-marker]:hidden">
              {f.q}<span aria-hidden className="text-muted text-2xl leading-none group-open:rotate-45 transition-transform">+</span>
            </summary>
            <p className="mt-3 text-muted leading-relaxed text-[17px]">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
    </>
  );
}
