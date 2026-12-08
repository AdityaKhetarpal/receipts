import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import AnswersCard from "@/components/AnswersCard";
import { SAVED } from "@/components/answers";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import type { ReceiptBundle } from "@/lib/run";
import bonkJson from "../../public/examples/bonk.json";

// The proof row under the input: real counts from the saved BONK check, computed at build time.
const bonk = bonkJson as unknown as ReceiptBundle;
const bonkLedger = new Ledger(bonk.ledger);
const bonkReport = verifyMemo(bonk.memo, bonkLedger);
const PROOF = {
  passed: bonkReport.claimChecks.filter((c) => c.status === "pass").length,
  total: bonk.memo.claims.length,
  calls: bonk.ledger.filter((e) => e.kind === "api").length,
  computed: bonk.ledger.filter((e) => e.kind === "derived").length,
};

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
    />
  );
}

async function Prices() {
  await connection();
  const { priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  return (
    <div className="grid md:grid-cols-2 gap-5">
      <div className="card p-7 sm:p-8">
        <h3 className="text-xl font-semibold">One memo</h3>
        <p className="mt-1 text-5xl font-bold tracking-tight">{priceUsdc} <span className="text-2xl font-semibold text-muted">USDC</span></p>
        <ul className="mt-6 grid gap-3">
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />Six plain answers and a seven-part memo</li>
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />Every figure with its CoinGecko source</li>
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />Saved for good at its own link</li>
        </ul>
      </div>
      <div className="card p-7 sm:p-8 shadow-[inset_0_0_0_2px_var(--brand)]">
        <h3 className="text-xl font-semibold">Memo + {watchDays}-day watch</h3>
        <p className="mt-1 text-5xl font-bold tracking-tight">{watchPriceUsdc} <span className="text-2xl font-semibold text-muted">USDC</span></p>
        <ul className="mt-6 grid gap-3">
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />Everything in one memo</li>
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />The agent re-checks the token every day on its own</li>
          <li className="flex gap-3 items-center"><span className="tick" aria-hidden />What changed, flagged by fixed rules in code</li>
        </ul>
      </div>
    </div>
  );
}

const CHECKS = [
  { q: "Who holds it?", body: "How much of the supply the 10 largest wallets hold, and whether holder numbers are growing or shrinking." },
  { q: "Can more be made?", body: "Whether anyone still holds the mint authority, so new tokens could appear." },
  { q: "Can wallets be frozen?", body: "Whether a freeze authority is still set, so someone could lock your tokens." },
  { q: "Is there enough liquidity?", body: "Pool liquidity as a share of market cap, compared with similar tokens in the same category." },
  { q: "How spread out is it?", body: "How much of the liquidity sits in the single largest pool." },
  { q: "Where is the price heading?", body: "Price change over 7 and 30 days, from CoinGecko's daily price history." },
];

const HOW = [
  { n: "1", t: "Fetch", b: `The agent makes about ${PROOF.calls} calls to CoinGecko's onchain API per token, and saves every answer with the time it was fetched.` },
  { n: "2", t: "Calculate", b: "Holder share, liquidity ratios, price change and comparisons with similar tokens are all worked out in code, never by the AI." },
  { n: "3", t: "Write", b: "An AI writes the memo, but it can't type a number. Every figure has to point to a saved answer or a calculation." },
  { n: "4", t: "Check", b: "Code compares every figure with its source. If one fails, the memo is rewritten (up to 3 drafts), or it's marked Not verified." },
];

const DATA = [
  ["Token info", "mint and freeze authority, holder count, top-10 share"],
  ["Token data", "price, market cap, 24h volume, liquidity"],
  ["Top holders", "the largest wallets and their share"],
  ["Holders chart", "how the holder count moved"],
  ["Pools", "every pool and its liquidity"],
  ["Daily price history", "30 days of OHLCV"],
  ["Category pools", "similar tokens to compare against"],
  ["Multi-token data", "the same figures for those similar tokens"],
];

const FAQ = [
  { q: "Does an AI write the memo?", a: "Yes. Gemini writes it from the saved CoinGecko data, but it isn't allowed to type numbers: each figure is a pointer that code fills in and checks. If Gemini is unavailable, a fixed template writes the memo instead, and the memo says which one wrote it." },
  { q: "What if a number doesn't match?", a: "The memo is rewritten up to 2 more times with the mismatches pointed out. If a figure still fails, the memo says Not verified and marks that figure in red." },
  { q: "Can I check it myself?", a: "Yes. Press Try to fake a number on any memo and watch the check catch it in your browser. Or download the proof file and re-check it offline with one command, with no keys and no internet." },
  { q: "Is this real money?", a: "Not yet. Payments run on Solana devnet with test USDC, which is free from faucet.circle.com." },
  { q: "Is this financial advice?", a: "No. It's a research aid that shows you the data and where every number came from." },
];

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Nav />
      <main className="flex-1">
        {/* Hero: the question, the input, one hard fact, and a real check you can try to break */}
        <section id="top" className="mx-auto max-w-[1220px] px-5 sm:px-8 pt-12 sm:pt-20 pb-20 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)] gap-12 lg:gap-14 items-start">
          <div>
            <h1 className="text-[40px] sm:text-6xl font-bold leading-[1.03] tracking-[-0.04em] text-balance">
              Know a Solana token before you buy it.
              <span className="block text-muted">Every number comes with its source.</span>
            </h1>
            <p className="mt-5 text-lg sm:text-xl text-muted leading-relaxed max-w-[580px]">
              Paste a token address. An AI agent pulls live CoinGecko data, works out the numbers in code, writes a short memo, and checks every figure against its source before you see it.
            </p>
            <div className="mt-8">
              <Suspense fallback={<div className="h-[148px] max-w-[600px] rounded-2xl bg-surface animate-pulse" />}>
                <App searchParams={searchParams} />
              </Suspense>
            </div>
            <dl className="mt-10 grid grid-cols-3 gap-4 max-w-[560px]">
              <div><dt className="sr-only">Figures checked</dt><dd className="text-3xl font-bold tracking-tight">{PROOF.passed}/{PROOF.total}</dd><dd className="text-sm text-muted">figures matched CoinGecko in the latest BONK check</dd></div>
              <div><dt className="sr-only">CoinGecko calls</dt><dd className="text-3xl font-bold tracking-tight">{PROOF.calls}</dd><dd className="text-sm text-muted">CoinGecko calls per token, each one saved</dd></div>
              <div><dt className="sr-only">Calculated in code</dt><dd className="text-3xl font-bold tracking-tight">{PROOF.computed}</dd><dd className="text-sm text-muted">figures calculated in code, not by the AI</dd></div>
            </dl>
          </div>
          <AnswersCard />
        </section>

        {/* The problem, in two lines */}
        <section className="mx-auto max-w-[1220px] px-5 sm:px-8 pb-20">
          <div className="max-w-[760px]">
            <Eyebrow>Why Proof of Post</Eyebrow>
            <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">AI token research sounds sure of itself. You can&apos;t tell which numbers are real.</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed">
              A chatbot&apos;s answer gives you no way to see where a holder count or a liquidity figure came from. Proof of Post is built the other way round: no number reaches the page unless code has matched it to the CoinGecko response it came from.
            </p>
          </div>
        </section>

        {/* The six checks, on the deep green band */}
        <section id="checks" className="bg-brand text-band-fg py-20 sm:py-24">
          <div className="mx-auto max-w-[1220px] px-5 sm:px-8">
            <Eyebrow dark>What we check</Eyebrow>
            <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08] max-w-[760px]">Six questions every buyer should ask, answered from CoinGecko&apos;s data</h2>
            <p className="mt-4 text-lg text-band-muted max-w-[640px]">Then a seven-part memo: snapshot, liquidity, who holds it, security flags, how it compares with similar tokens, risks and a verdict.</p>
            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {CHECKS.map((c) => (
                <div key={c.q} className="rounded-2xl bg-white text-fg p-6">
                  <h3 className="text-xl font-semibold text-brand">{c.q}</h3>
                  <p className="mt-2 text-muted leading-relaxed">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How each number is checked */}
        <section id="how" className="mx-auto max-w-[1220px] px-5 sm:px-8 py-20 sm:py-24">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">How each number is checked</h2>
          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {HOW.map((h) => (
              <li key={h.n} className="card p-6">
                <p className="font-mono text-sm font-semibold text-brand">{h.n}</p>
                <h3 className="mt-3 text-xl font-semibold">{h.t}</h3>
                <p className="mt-2 text-muted leading-relaxed">{h.b}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 card-soft p-6 sm:p-8 grid md:grid-cols-[1fr_auto] gap-5 items-center">
            <div>
              <h3 className="text-2xl font-bold tracking-tight">Don&apos;t take our word for it. Try to break it.</h3>
              <p className="mt-2 text-muted leading-relaxed max-w-[640px]">
                Press <strong className="text-fg">Try to fake a number</strong> on the card at the top. One figure is raised by 25% in your browser, and the check catches it straight away. Every memo has a proof file you can re-check offline, too.
              </p>
            </div>
            <Link href="/#top" className="btn">Try to fake a number</Link>
          </div>
        </section>

        {/* Saved memos: no wallet needed */}
        <section id="example" className="mx-auto max-w-[1220px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>No wallet needed</Eyebrow>
          <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">See a finished memo</h2>
          <p className="mt-4 text-lg text-muted max-w-[640px]">Real checks saved on {new Date(bonk.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}, re-checked in your browser when you open them.</p>
          <div className="mt-8 grid sm:grid-cols-3 gap-4">
            {SAVED.map((s) => (
              <Link key={s.slug} href={`/e/${s.slug}`} className="card p-6 group hover:shadow-[inset_0_0_0_1.5px_var(--brand)] transition-shadow">
                <p className="font-mono text-sm text-muted">{s.label}</p>
                <p className="mt-1 text-xl font-semibold">{s.name}</p>
                <p className="mt-6 font-semibold text-brand">Open the {s.label} memo →</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-[1220px] px-5 sm:px-8">
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">Pay per memo, on Solana</h2>
            <p className="mt-4 text-lg text-muted max-w-[680px]">
              No account. Pay from your browser wallet, scan a Solana Pay QR code, or use the Blink. The payment names the token you&apos;re paying for, and the server checks it on-chain before the agent starts. Devnet only for now (test USDC).
            </p>
            <div className="mt-10">
              <Suspense fallback={<div className="h-64 rounded-2xl bg-white animate-pulse" />}><Prices /></Suspense>
            </div>
          </div>
        </section>

        {/* The data */}
        <section id="data" className="mx-auto max-w-[1220px] px-5 sm:px-8 py-20 sm:py-24 grid lg:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] gap-10">
          <div>
            <Eyebrow>The data</Eyebrow>
            <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">Built on CoinGecko&apos;s onchain data</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed">Every memo shows which of these calls each figure came from, and when it was fetched.</p>
          </div>
          <ul className="card divide-y divide-line">
            {DATA.map(([t, d]) => (
              <li key={t} className="px-5 py-3.5 flex flex-wrap justify-between gap-x-6 gap-y-1">
                <span className="font-semibold">{t}</span><span className="text-muted">{d}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-[1220px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>FAQ</Eyebrow>
          <h2 className="mt-2 text-3xl sm:text-[44px] font-bold tracking-[-0.035em] leading-[1.08]">Questions</h2>
          <div className="mt-8 max-w-[820px]">
            {FAQ.map((f) => (
              <details key={f.q} className="group border-t border-line last:border-b py-5">
                <summary className="cursor-pointer list-none flex justify-between gap-6 text-lg font-semibold py-1 [&::-webkit-details-marker]:hidden">
                  {f.q}<span aria-hidden className="text-muted text-2xl leading-none group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-3 text-muted leading-relaxed text-[17px]">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-[1220px] px-5 sm:px-8 pb-24">
          <div className="rounded-3xl bg-brand text-band-fg p-8 sm:p-12 flex flex-wrap items-center justify-between gap-6">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">Check a token now</h2>
            <Link href="/#top" className="btn !bg-mint !text-brand hover:!bg-white">Paste a token address</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
