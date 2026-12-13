import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import AnswersCard from "@/components/AnswersCard";
import { Nav, Footer } from "@/components/SiteChrome";
import { HowSection, PROOF, bonkDay } from "@/components/Sections";
import { payConfig } from "@/lib/solana";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" }, openGraph: { url: "/" } };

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

// Structured data for search engines and AI answer engines.
const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  description: "Paste a Solana token and get a short memo built from live CoinGecko data, with every figure checked against its source. Paid in USDC on Solana devnet.",
}).replace(/</g, "\\u003c");

// Everything that isn't the product itself lives on its own page.
const MORE = [
  { href: "/check", t: "Check a claim", b: "Paste an X post about a token. See which of its numbers were true when it was posted." },
  { href: "/how", t: "Why trust it", b: "How each figure is matched to CoinGecko, and a table you can try to break." },
  { href: "/examples", t: "Example memos", b: "Saved memos for BONK, SOL, Tesla and more. Free to open, no wallet." },
  { href: "/pricing", t: "Pricing", b: "Pay per memo in USDC, or add a daily watch. No account needed." },
  { href: "/faq", t: "FAQ", b: "Who writes the memo, what happens if a number is wrong, and more." },
];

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
              <p className="mt-1.5 text-[15px] leading-snug text-[#ffe1cf]">Makes about {PROOF.calls} CoinGecko calls, works out the risks in code, then writes a memo that can&apos;t type its own numbers.</p>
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

        <HowSection />

        {/* Everything else, one link away */}
        <section aria-label="More" className="mx-auto max-w-[1180px] px-5 sm:px-8 pt-16 sm:pt-20 pb-20 sm:pb-24">
          <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-tight">More about Proof of Post</h2>
          <ul className="mt-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {MORE.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className="card p-5 h-full flex flex-col hover:shadow-[inset_0_0_0_1.5px_var(--acc-2)] transition-shadow">
                  <span className="font-semibold">{m.t}</span>
                  <span className="mt-1.5 text-sm text-muted leading-snug">{m.b}</span>
                  <span className="mt-auto pt-4 text-sm font-semibold text-acc" aria-hidden>Open →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
