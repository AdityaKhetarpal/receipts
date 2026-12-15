import DemoVideoButton from "@/components/DemoVideo";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import AnswersCard from "@/components/AnswersCard";
import RecentChecks from "@/components/RecentChecks";
import { Nav, Footer } from "@/components/SiteChrome";
import { HowSection, PROOF } from "@/components/Sections";
import { payConfig } from "@/lib/solana";
import { SITE_NAME, SITE_URL, OG_IMAGES } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" }, openGraph: { url: "/", images: OG_IMAGES } };

// ?token=<mint> pre-fills the address (used by the "open in Phantom" link on phones).
// Shown while the live form streams in: the same white bar, field and button, so nothing jumps or looks empty.
function InputShell() {
  const { priceUsdc } = payConfig();
  return (
    <div aria-hidden>
      <div className="composer w-full max-w-[640px] mx-auto">
        <div className="composer-field"><span className="composer-input text-[#8a7d74] !font-sans !text-[16px]">Paste a Solana token address</span></div>
        <div className="composer-bar">
          <span className="seg"><span className="seg-thumb" /><span className="h-9 px-3.5 grid place-items-center text-sm font-semibold relative">One memo</span><span className="h-9 px-3.5 grid place-items-center text-sm font-semibold text-[#6b5f57] relative">+ 7-day watch</span></span>
          <span className="composer-go">Get the memo<span className="composer-price">{priceUsdc} USDC</span><span className="composer-arrow" /></span>
        </div>
      </div>
      <div className="mt-5 h-[34px]" />
    </div>
  );
}

async function App({ searchParams }: { searchParams: Promise<{ token?: string | string[]; plan?: string | string[] }> }) {
  await connection();
  const { mode, priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  const { token, plan } = await searchParams;
  return (
    <ReceiptsApp
      paymentMode={mode}
      priceUsdc={priceUsdc}
      watchPriceUsdc={watchPriceUsdc}
      watchDays={watchDays}
      initialAddress={typeof token === "string" ? token : ""}
      initialKind={plan === "watch" ? "watch" : "memo"}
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
        <section id="top" className="ember on-dark mx-[max(1.5vw,10px)] mt-3 rounded-[28px] sm:rounded-[36px] px-[max(4vw,16px)] pt-16 sm:pt-24 overflow-hidden">
          <div className="mx-auto max-w-[1040px] text-center flex flex-col items-center">
            <DemoVideoButton variant="hero" className="mb-8" />
            <h1 className="text-[40px] sm:text-6xl lg:text-[68px] font-bold leading-[0.98] tracking-[-0.05em] text-balance">
              Check a Solana token before you buy.
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-[#ffe1cf] leading-relaxed max-w-[560px] text-balance">
              A one-page memo from live CoinGecko data. Every number shows its source.
            </p>
            <div className="mt-10 w-full max-w-[640px] text-left">
              <Suspense fallback={<InputShell />}>
                <App searchParams={searchParams} />
              </Suspense>
            </div>
          </div>

          {/* Why it exists, what it does, one hard fact: plain columns on the frame, no cards */}
          <ul className="mt-20 sm:mt-24 mx-auto max-w-[900px] grid sm:grid-cols-3 gap-x-12 gap-y-7 text-left">
            <li className="border-t border-white/25 pt-4">
              <p className="text-sm font-semibold text-white">The problem</p>
              <p className="mt-1 text-[15px] leading-snug text-[#ffe1cf]">Token numbers get shared with no source.</p>
            </li>
            <li className="border-t border-white/25 pt-4">
              <p className="text-sm font-semibold text-white">What it does</p>
              <p className="mt-1 text-[15px] leading-snug text-[#ffe1cf]">Pulls CoinGecko data and checks every figure in code.</p>
            </li>
            <li className="border-t border-white/25 pt-4">
              <p className="text-sm font-semibold text-white">The proof</p>
              <p className="mt-1 text-[15px] leading-snug text-[#ffe1cf]">{PROOF.passed} of {PROOF.total} figures matched in the latest <Link href="/e/bonk" className="underline underline-offset-2 text-white">BONK check</Link>.</p>
            </li>
          </ul>

          {/* The live demo: a real saved check in a browser frame. Switch tokens, open it, try to break it. */}
          <div className="mt-20 sm:mt-24 mx-auto max-w-[820px] rounded-t-[22px] bg-night px-3 pb-3 sm:px-4 sm:pb-4 shadow-[0_-30px_80px_-30px_rgba(0,0,0,.6)] [&_.card-soft]:!bg-white">
            <AnswersCard frameHost={new URL(SITE_URL).host} />
          </div>
        </section>

        <RecentChecks />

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
          {/* Phones only: the demo sits right under the FAQ card */}
          <div className="sm:hidden">
            <DemoVideoButton variant="menuCard" className="!mt-3" />
          </div>
        </section>
      </main>
      <Footer demoInBody />
    </>
  );
}
