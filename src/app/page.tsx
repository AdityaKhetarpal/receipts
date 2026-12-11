import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import AnswersCard from "@/components/AnswersCard";
import ProofTable from "@/components/ProofTable";
import { SAVED, sixAnswers } from "@/components/answers";
import TokenLogo from "@/components/TokenLogo";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";
import { Ledger } from "@/lib/ledger";
import { verifyMemo } from "@/lib/verifier";
import { SECTION_KEYS, SECTION_TITLES } from "@/lib/memo-schema";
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
/** The answer without its leading "Yes." or "No.", for the short side panels. */
const plain = (key: string) => answer(key).replace(/^(yes|no)\.\s*/i, "").replace(/\.$/, "");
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
      <div className="card p-7">
        <p className="text-sm font-semibold text-muted">One memo</p>
        <p className="mt-1 text-5xl font-bold tracking-[-0.04em]">{priceUsdc}<span className="ml-1.5 text-xl font-semibold text-muted">USDC</span></p>
        <ul className="mt-6 grid gap-3 text-[15px]">
          <Tick>Six plain answers and a seven-part memo</Tick>
          <Tick>A source for every figure</Tick>
          <Tick>Compared with similar tokens</Tick>
          <Tick>Proof file to re-check offline</Tick>
        </ul>
      </div>
      <div className="rounded-[20px] bg-night text-band-fg p-7 on-dark">
        <p className="text-sm font-semibold text-mint">Memo + {watchDays}-day watch</p>
        <p className="mt-1 text-5xl font-bold tracking-[-0.04em]">{watchPriceUsdc}<span className="ml-1.5 text-xl font-semibold text-band-muted">USDC</span></p>
        <ul className="mt-6 grid gap-3 text-[15px]">
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />Everything in One memo, plus:</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />The agent re-checks the token every day on its own</li>
          <li className="flex gap-3 items-center"><span className="tick !bg-mint after:!border-night" aria-hidden />What changed, flagged by fixed rules in code</li>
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
  { n: "01", t: "Fetch", i: "↓", b: `About ${PROOF.calls} calls to CoinGecko's onchain API per token. Every answer is saved with the time it was fetched.` },
  { n: "02", t: "Calculate", i: "Σ", b: "Holder share, liquidity ratios, price change and comparisons with similar tokens are all worked out in code." },
  { n: "03", t: "Write", i: "✎", b: "An AI writes the memo, but it can't type a number. Each figure points to a saved answer or a calculation." },
  { n: "04", t: "Check", i: "✓", b: "Code compares every figure with its source. If any fails, the memo is rewritten up to 2 more times, or marked Not verified." },
];

const DATA = [
  "Token info and security flags", "Price and market cap", "Top holders", "Holder chart",
  "Liquidity pools", "Daily price history", "Similar tokens in the same category",
];

const FAQ = [
  { q: "Does an AI write the memo?", a: "Yes. Gemini writes it from the saved CoinGecko data, but it can't type numbers: each figure is a pointer that code fills in and checks. If Gemini is busy, a free backup model (Groq) writes it, and if that fails too, a fixed template does. The memo says which one wrote it." },
  { q: "What if a number doesn't match?", a: "The memo is rewritten up to 2 more times with the mismatches pointed out. If a figure still fails, the memo says Not verified and marks that figure in red." },
  { q: "Can I check it myself?", a: "Yes. Press Try to fake a number on any memo and watch the check catch it in your browser. Or download the proof file and re-check it offline with one command, with no keys and no internet." },
  { q: "Is this real money?", a: "Not yet. Payments run on Solana devnet with test USDC, which is free from faucet.circle.com." },
  { q: "Is this financial advice?", a: "No. It's a research aid that shows you the data and where every number came from." },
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
        <section id="top" className="ember on-dark mx-[max(1.5vw,10px)] mt-3 rounded-[28px] sm:rounded-[36px] px-[max(4vw,16px)] pt-16 sm:pt-24 overflow-hidden">
          <div className="mx-auto max-w-[1040px] text-center flex flex-col items-center">
            <h1 className="text-[40px] sm:text-6xl lg:text-[84px] font-bold leading-[0.98] tracking-[-0.05em] text-balance">
              Know a Solana token before you buy it.
              <span className="block text-mint">Every number comes with its source.</span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-[#ffe1cf] leading-relaxed max-w-[600px]">
              Paste a token address. An agent pulls live CoinGecko data and works out the numbers in code. AI writes a short memo, and code checks every figure against its source before you see it.
            </p>
            <div className="mt-9 w-full max-w-[640px] text-left [&_form]:!rounded-[28px] sm:[&_form]:!rounded-full [&_form]:!max-w-none [&_form_button]:!rounded-full">
              <Suspense fallback={<div className="h-[148px] rounded-full bg-white/15 animate-pulse" />}>
                <App searchParams={searchParams} />
              </Suspense>
            </div>
          </div>

          {/* The dashboard: a real saved check you can switch, open and try to break */}
          <div className="mt-14 mx-auto max-w-[1080px] rounded-t-[22px] bg-night p-3 sm:p-4 grid lg:grid-cols-[180px_minmax(0,1fr)_230px] gap-4 shadow-[0_-30px_80px_-30px_rgba(0,0,0,.6)]">
            <nav aria-label="Saved memo" className="hidden lg:grid gap-1 content-start text-sm">
              <Link href="/e/bonk" className="rounded-lg bg-[#2a120c] px-3 py-2 text-white">Memo</Link>
              <Link href="/e/bonk#sources" className="rounded-lg px-3 py-2 text-band-muted hover:text-white">Sources</Link>
              <Link href="/#break" className="rounded-lg px-3 py-2 text-band-muted hover:text-white">Checks · {PROOF.passed}/{PROOF.total}</Link>
              <Link href="/e/bonk" className="rounded-lg px-3 py-2 text-band-muted hover:text-white">Proof file</Link>
            </nav>
            <div className="[&_.card-soft]:!bg-white">
              <AnswersCard />
            </div>
            <ul className="hidden lg:grid gap-2.5 content-start text-sm" aria-label="From the saved BONK check">
              <li className="rounded-2xl bg-[#2a120c] p-4">
                <p className="font-semibold text-white">Liquidity</p>
                <p className="text-band-muted">{answer("liquidity")}</p>
              </li>
              <li className="rounded-2xl bg-[#2a120c] p-4">
                <p className="font-semibold text-white">Mint and freeze</p>
                <p className="text-band-muted">{plain("mint")}. {plain("freeze")}.</p>
              </li>
              <li className="rounded-2xl bg-[#2a120c] p-4">
                <p className="font-semibold text-white">Paid on Solana</p>
                <p className="text-band-muted">USDC from your wallet, a Solana Pay QR code or a Blink. Devnet for now.</p>
              </li>
            </ul>
          </div>
        </section>

        {/* Proof row: real counts from the saved BONK check */}
        <section aria-label="From the latest BONK check" className="mx-auto max-w-[1080px] px-5 sm:px-8 pt-8 pb-4">
          <dl className="flex flex-wrap justify-center gap-x-10 gap-y-3 text-center">
            <div className="flex items-baseline gap-2"><dt className="sr-only">Figures matched</dt><dd className="text-2xl font-bold">{PROOF.passed} / {PROOF.total}</dd><dd className="text-sm text-muted">figures matched CoinGecko</dd></div>
            <div className="flex items-baseline gap-2"><dt className="sr-only">CoinGecko calls</dt><dd className="text-2xl font-bold">{PROOF.calls}</dd><dd className="text-sm text-muted">API calls, each one saved</dd></div>
            <div className="flex items-baseline gap-2"><dt className="sr-only">Calculated in code</dt><dd className="text-2xl font-bold">{PROOF.computed}</dd><dd className="text-sm text-muted">numbers calculated in code</dd></div>
          </dl>
          <p className="mt-2 text-center text-xs text-muted">Latest BONK check, {bonkDay}</p>
        </section>

        {/* The problem, and what a sourced answer looks like */}
        <section className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)] gap-10 items-center">
          <div>
            <Eyebrow>Why Proof of Post</Eyebrow>
            <h2 className={`mt-2 ${H2}`}>AI token research sounds sure of itself. You can&apos;t tell which numbers are real.</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed max-w-[560px]">
              A chatbot gives you no way to see where a holder count or a liquidity figure came from. Proof of Post is built the other way round: no number reaches the page unless code has matched it to the CoinGecko response it came from.
            </p>
          </div>
          <div className="grid gap-3">
            <div className="card p-5">
              <p className="text-xs font-semibold text-muted">What a chatbot answer looks like</p>
              <p className="mt-2 text-lg leading-snug">&ldquo;BONK has about a million holders and healthy liquidity. The top wallets hold roughly 40%.&rdquo;</p>
              <p className="mt-2 text-sm text-acc font-medium">No sources. Which of these is right?</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-semibold text-muted">The same answers in a Proof of Post memo</p>
              <table className="mt-2 w-full text-sm">
                <caption className="sr-only">Three figures from the saved BONK memo and their sources</caption>
                <tbody>
                  <tr className="border-t border-line"><th scope="row" className="py-2.5 text-left font-medium">Holders</th><td className="font-mono font-semibold">{typeof holders === "number" ? holders.toLocaleString("en-US") : "n/a"}</td><td className="text-right text-muted text-xs">CoinGecko · holders.count</td></tr>
                  <tr className="border-t border-line"><th scope="row" className="py-2.5 text-left font-medium">Liquidity vs market cap</th><td className="font-mono font-semibold">{typeof liqPct === "number" ? `${(liqPct * 100).toFixed(1)}%` : "n/a"}</td><td className="text-right text-muted text-xs">calculated in code</td></tr>
                  <tr className="border-t border-line"><th scope="row" className="py-2.5 text-left font-medium">10 largest wallets</th><td className="font-mono font-semibold">{typeof top10 === "number" ? `${top10.toFixed(1)}%` : "n/a"}</td><td className="text-right text-muted text-xs">calculated in code</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* What you get */}
        <section id="what" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>What you get</Eyebrow>
          <h2 className={`mt-2 ${H2} max-w-[760px]`}>Six plain answers, then one page on the token in seven parts.</h2>
          <ol className="mt-6 flex flex-wrap gap-2" aria-label="The seven parts of a memo">
            {SECTION_KEYS.map((k, i) => (
              <li key={k} className="chip bg-white"><span className="text-muted mr-1.5 font-mono text-xs">{String(i + 1).padStart(2, "0")}</span>{SECTION_TITLES[k]}</li>
            ))}
          </ol>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CHECKS.map((c) => (
              <div key={c.q} className="card p-6">
                <h3 className="text-xl font-semibold tracking-tight">{c.q}</h3>
                <p className="mt-2 text-muted leading-relaxed">{c.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How each number is checked */}
        <section id="how" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
            <Eyebrow>How it works</Eyebrow>
            <h2 className={`mt-2 ${H2}`}>Every number is checked before you see it</h2>
            <p className="mt-4 text-lg text-muted max-w-[620px]">The same four steps run on their own for every token.</p>
            <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {HOW.map((h) => (
                <li key={h.n} className="rounded-[20px] bg-bg p-6">
                  <span className="grid place-items-center size-10 rounded-xl bg-acc-bg text-acc text-lg font-bold" aria-hidden>{h.i}</span>
                  <p className="mt-5 font-mono text-xs text-muted">{h.n}</p>
                  <h3 className="text-xl font-semibold">{h.t}</h3>
                  <p className="mt-2 text-muted leading-relaxed">{h.b}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Try to break it */}
        <section id="break" className="mx-auto max-w-[1180px] px-5 sm:px-8 py-20 sm:py-24">
          <ProofTable />
        </section>

        {/* Saved memos: no wallet needed */}
        <section id="example" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>Examples</Eyebrow>
          <h2 className={`mt-2 ${H2}`}>See a finished memo, free</h2>
          <p className="mt-4 text-lg text-muted max-w-[640px]">Eight real saved checks. No wallet needed, and your browser checks each one again when you open it.</p>
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {SAVED.map((s) => (
              <Link key={s.slug} href={`/e/${s.slug}`} className="card p-4 sm:p-5 h-full flex flex-col hover:shadow-[inset_0_0_0_1.5px_var(--acc-2)] transition-shadow">
                <div className="flex items-center gap-3 min-w-0">
                  <TokenLogo src={s.logo} symbol={s.label} size={40} className="shrink-0" />
                  <div className="min-w-0">
                    <p className="font-mono text-sm text-muted">{s.label}</p>
                    <p className="text-base sm:text-lg font-semibold leading-tight truncate" title={s.name}>{s.name}</p>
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
            <h2 className={`mt-2 ${H2}`}>Pay per memo, on Solana</h2>
            <p className="mt-4 text-lg text-muted leading-relaxed">
              No account and no subscription. The payment names the token you paid for, and the server checks it on-chain before the agent starts. Devnet only for now (test USDC).
            </p>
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
          <p className="mt-4 text-lg text-muted max-w-[640px]">Each memo draws on seven kinds of CoinGecko data. Every answer is saved, so each figure can point to where it came from.</p>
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
        <section id="faq" className="mx-auto max-w-[1180px] px-5 sm:px-8 pb-20 sm:pb-24">
          <Eyebrow>FAQ</Eyebrow>
          <h2 className={`mt-2 ${H2}`}>Questions</h2>
          <div className="mt-8 max-w-[820px]">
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
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em]">Check your next token before you buy it.</h2>
            <p className="mt-3 text-lg text-[#ffe9dc]">Get a memo where every number comes with its source.</p>
            <Link href="/#top" className="btn mt-8 !bg-white !text-fg hover:!bg-[#fff3ec]">Paste a token address</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
