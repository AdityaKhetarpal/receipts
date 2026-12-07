import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import HeroPreview from "@/components/HeroPreview";
import NetBackground from "@/components/NetBackground";
import { Nav, Footer } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";

// ?token=<mint> pre-fills the address (used by the "open in Phantom app" link on phones).
async function App({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  await connection();
  const { mode, priceUsdc } = payConfig();
  const token = (await searchParams).token;
  return (
    <ReceiptsApp
      paymentMode={mode}
      priceUsdc={priceUsdc}
      initialAddress={typeof token === "string" ? token : ""}
      aside={<HeroPreview />}
    />
  );
}

const HOW = [
  { n: "01", title: "Every call is logged", body: "Each CoinGecko response goes into a ledger with its endpoint, parameters, timestamp and raw JSON." },
  { n: "02", title: "Math happens in code", body: "Holder share, liquidity ratios, price change and peer percentiles are computed in TypeScript, never by a model." },
  { n: "03", title: "Figures become claims", body: "The memo can't contain a loose number. Every figure is a claim that points to a ledger entry or a computed metric." },
  { n: "04", title: "A verifier signs off", body: "Code re-checks every claim against the ledger. Anything that doesn't match is rewritten, or the memo is labelled NOT VERIFIED." },
];

const EXAMPLES = [
  { slug: "bonk", name: "Bonk", symbol: "BONK" },
  { slug: "wif", name: "dogwifhat", symbol: "WIF" },
  { slug: "popcat", name: "Popcat", symbol: "POPCAT" },
];

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Nav />
      <main className="flex-1">
        <section className="relative overflow-hidden">
          <NetBackground />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-8 sm:pt-14 pb-16 space-y-8 sm:space-y-10">
            <div className="max-w-3xl space-y-4 sm:space-y-5">
              <p className="hidden sm:inline-flex items-center gap-2 rounded-full border border-line bg-surface/60 px-3 py-1 text-xs text-muted">
                <span className="text-brand">●</span> AI research agent for Solana tokens
              </p>
              <h1 className="text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.05]">
                Token due diligence where <span className="text-brand">every number</span> has a receipt.
              </h1>
              <p className="text-base sm:text-lg text-muted max-w-2xl leading-relaxed">
                Paste a Solana token and pay a small USDC fee. An agent pulls live CoinGecko data and writes a short risk memo.{" "}
                <span className="hidden sm:inline">Code checks every figure against the logged API responses before the memo can say <span className="text-ok font-medium">verified</span>.</span>
              </p>
            </div>
            <Suspense fallback={<div className="panel h-72 animate-pulse" />}>
              <App searchParams={searchParams} />
            </Suspense>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 scroll-mt-16">
          <p className="text-xs uppercase tracking-[0.25em] text-brand">How it works</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight max-w-2xl">You don&apos;t have to trust the model. The receipts are attached.</h2>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {HOW.map((h) => (
              <div key={h.n} className="panel p-5">
                <p className="font-mono text-sm text-brand">{h.n}</p>
                <h3 className="mt-3 font-semibold">{h.title}</h3>
                <p className="mt-1.5 text-sm text-muted leading-relaxed">{h.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">
            Try it yourself: open any receipt and press <span className="text-fg font-medium">Tamper with a figure</span>. The verifier catches the change in your browser.
          </p>
        </section>

        <section id="examples" className="mx-auto max-w-6xl px-4 sm:px-6 pb-20 scroll-mt-16">
          <p className="text-xs uppercase tracking-[0.25em] text-brand">No wallet handy?</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Open a saved receipt</h2>
          <div className="mt-8 grid sm:grid-cols-3 gap-4">
            {EXAMPLES.map((e) => (
              <Link key={e.slug} href={`/e/${e.slug}`} className="group panel p-5 hover:border-brand/60 transition-colors">
                <p className="font-mono text-xs text-muted">{e.symbol}</p>
                <p className="mt-1 text-lg font-semibold">{e.name}</p>
                <p className="mt-4 text-sm text-muted group-hover:text-fg">View the verified memo →</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
