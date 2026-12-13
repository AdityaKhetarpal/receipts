import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import AnswersCard from "@/components/AnswersCard";
import FactCheck, { type FactRow } from "@/components/FactCheck";
import AnswerTiles, { type Tile } from "@/components/AnswerTiles";
import ProofTable from "@/components/ProofTable";
import { SHOWCASE_SAVED, sixAnswers } from "@/components/answers";
import TokenLogo from "@/components/TokenLogo";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import HowTimeline from "@/components/HowTimeline";
import { payConfig } from "@/lib/solana";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import type { ReceiptBundle } from "@/lib/run";
import bonkJson from "../../public/examples/bonk.json";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" }, openGraph: { url: "/" } };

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
  { q: "Where is the price heading?", big: signed(P30), tone: P30 !== null && P30 < 0 ? "bad" : P30 !== null ? "ok" : undefined, caption: "price change over 30 days", source: "Calculated in code",
    pills: [{ label: "7 days", value: signed(P7), bad: (P7 ?? 0) < 0 }, { label: "30 days", value: signed(P30), bad: (P30 ?? 0) < 0 }] },
];

// ?token=<mint> pre-fills the address (used by the "open in Phantom" link on phones).
async function App({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  await connection();
  const { mode, priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  const token = (await searchParams).token;
  return (
    <ReceiptsApp
      paymentMode={mode}
      priceUsdc={priceUsdc}
      watchPriceUsdc={watchPriceUsdc}
      watchDays={watchDays}
      initialAddress={typeof token === "string" ? token : ""}
      center
    />
  );
}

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
        <ul className="mt-6 grid gap-3 text-[15px]">
          <Tick>Six answers and a full memo</Tick>
          <Tick>A source for every figure</Tick>
          <Tick>Compared with similar tokens</Tick>
          <Tick>PDF with a Verified stamp</Tick>
        </ul>
        <Link href="/#top" className="mt-7 inline-flex w-full justify-center items-center h-11 rounded-full bg-[#141414] text-white font-semibold text-[15px] hover:bg-[#2c211c] transition-colors">Get a memo</Link>
      </div>
      <div className="rounded-[20px] bg-night text-band-fg p-7 on-dark flex flex-col">
        <p className="text-sm font-semibold text-mint">Memo + {watchDays}-day watch</p>
        <p className="mt-1 text-5xl font-bold tracking-[-0.04em]">{watchPriceUsdc}<span className="ml-1.5 text-xl font-semibold text-band-muted">USDC</span></p>
        <ul className="mt-6 grid gap-3 text-[15px]">
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Everything in One memo</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Re-checked every day</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Changes flagged for you</li>
        </ul>
        <Link href="/#top" className="mt-7 inline-flex w-full justify-center items-center h-11 rounded-full bg-white text-[#141414] font-semibold text-[15px] hover:bg-[#ffe1cf] transition-colors">Get memo + watch</Link>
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
  { q: "Does an AI write the memo?", a: "Yes, Gemini (or a backup) writes it, but it can't type numbers. Code fills in and checks every figure." },
  { q: "What if a number doesn't match?", a: "It's rewritten up to twice. If a figure still fails, it's marked in red and the memo says Not verified." },
  { q: "Can I check it myself?", a: "Yes. Press Try to fake a number on any memo, or re-check the proof file offline." },
  { q: "Is this real money?", a: "Not yet. It runs on Solana devnet with free test USDC." },
  { q: "Is this financial advice?", a: "No. It shows you the data and where it came from." },
];

// Structured data for search engines and AI answer engines. The FAQ entries are the same
// array the page renders, so the markup can't drift from what visitors see.
const JSON_LD = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    description: "Paste a Solana token and get a short memo built from live CoinGecko data, with every figure checked against its source. Paid in USDC on Solana devnet.",
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  },
]).replace(/</g, "\\u003c");

const H2 = "text-3xl sm:text-[46px] font-bold tracking-[-0.04em] leading-[1.05]";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      <Nav />
      <main className="flex-1">
        {/* Hero: the ember frame, with the input on top and a real saved check below */}
        <section id="top" className="ember on-dark mx-[max(1.5vw,10px)] mt-3 rounded-[28px] sm:rounded-[36px] px-[max(4vw,16px)] pt-12 sm:pt-16 overflow-hidden">
          <div className="mx-auto max-w-[1040px] text-center flex flex-col items-center">
            <p className="text-sm font-semibold text-[#ffe1cf] tracking-wide">Token checks for Solana traders</p>
            <h1 className="mt-3 text-[38px] sm:text-6xl lg:text-[68px] font-bold leading-[0.98] tracking-[-0.05em] text-balance">
              Know a Solana token before you buy it.
              <span className="block text-mint">Every number, sourced.</span>
            </h1>
            <p className="mt-5 text-lg text-[#ffe1cf] leading-relaxed max-w-[620px]">
              Paste a token address. An agent pulls live CoinGecko data and writes a one-page memo on who holds it, whether more can be minted and how deep the liquidity is, with a source for every figure.
            </p>
            <div className="mt-7 w-full max-w-[640px] text-left [&_form]:!rounded-[28px] sm:[&_form]:!rounded-full [&_form]:!max-w-none [&_form_button]:!rounded-full">
              <Suspense fallback={<div className="h-[148px] rounded-full bg-white/15 animate-pulse" />}>
                <App searchParams={searchParams} />
              </Suspense>
            </div>
          </div>

          {/* What it is, why it exists, and one hard fact, before the demo */}
          <ul className="mt-7 mx-auto max-w-[980px] grid sm:grid-cols-3 gap-3 text-left">
            <li className="rounded-2xl bg-white/10 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-mint">The problem</p>
              <p className="mt-1.5 text-[15px] leading-snug text-[#ffe1cf]">Posts, group chats and AI chatbots quote token numbers with no source. You can&apos;t tell which ones are real.</p>
            </li>
            <li className="rounded-2xl bg-white/10 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-mint">What it does</p>
              <p className="mt-1.5 text-[15px] leading-snug text-[#ffe1cf]">Fetches about {PROOF.calls} CoinGecko answers, works out the risks in code, then writes a memo that can&apos;t type its own numbers.</p>
            </li>
            <li className="rounded-2xl bg-white/10 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-mint">The proof</p>
              <p className="mt-1.5 text-[15px] leading-snug text-[#ffe1cf]"><strong className="text-white text-lg">{PROOF.passed} of {PROOF.total}</strong> figures matched CoinGecko in the latest BONK check ({bonkDay}). <Link href="/e/bonk" className="underline underline-offset-2 text-white">Open it</Link></p>
            </li>
          </ul>
          <p className="mt-4 text-center text-sm text-[#ffe1cf]">Saw a token shilled on X? <Link href="/check" className="font-semibold underline underline-offset-2 text-white">Check the post&apos;s claims</Link></p>

          {/* The live demo: a real saved check in a browser frame. Switch tokens, open it, try to break it. */}
          <div className="mt-14 mx-auto max-w-[820px] rounded-t-[22px] bg-night px-3 pb-3 sm:px-4 sm:pb-4 shadow-[0_-30px_80px_-30px_rgba(0,0,0,.6)] [&_.card-soft]:!bg-white">
            <AnswersCard frameHost={new URL(SITE_URL).host} />
          </div>
        </section>

        {/* The problem, and what a sourced answer looks like */}
        <section className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)] gap-10 items-center">
          <div>
            <Eyebrow>Why Proof of Post</Eyebrow>
            <h2 className={`mt-2 ${H2}`}>AI sounds sure. Its numbers often aren&apos;t.</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed max-w-[480px]">Here, no number reaches the page until code matches it to its CoinGecko source.</p>
          </div>
          <FactCheck rows={FACTS} />
        </section>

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

        {/* How each number is checked */}
        <section id="how" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
            <Eyebrow>How it works</Eyebrow>
            <h2 className={`mt-2 ${H2}`}>Every number is checked before you see it</h2>
            <HowTimeline steps={HOW} />
          </div>
        </section>

        {/* Try to break it */}
        <section id="break" className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24">
          <ProofTable />
        </section>

        {/* Saved memos: no wallet needed */}
        <section id="example" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>Examples</Eyebrow>
          <h2 className={`mt-2 ${H2}`}>See a finished memo</h2>
          <p className="mt-4 text-lg text-muted">Bitcoin, ether and two stocks, all on Solana. Free, no wallet.</p>
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {SHOWCASE_SAVED.map((s) => (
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
        </section>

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

        <section className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20">
          <div className="ember-band rounded-[28px] px-6 py-14 sm:py-20 text-center">
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em]">Check your next token first.</h2>
                        <Link href="/#top" className="btn mt-8 !bg-white !text-fg hover:!bg-[#fff3ec]">Paste a token address</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
