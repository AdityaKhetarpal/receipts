import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import { payConfig } from "@/lib/solana";

// Payment settings come from env at request time.
// ?token=<mint> pre-fills the address (used by the "open in Phantom app" link on phones).
async function App({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  await connection();
  const { mode, priceUsdc } = payConfig();
  const token = (await searchParams).token;
  return <ReceiptsApp paymentMode={mode} priceUsdc={priceUsdc} initialAddress={typeof token === "string" ? token : ""} />;
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 space-y-8">
      <header className="space-y-3">
        <p className="text-xs uppercase tracking-[0.3em] text-muted">Receipts</p>
        <h1 className="text-4xl sm:text-5xl font-bold leading-tight">Token due diligence where every number has a receipt.</h1>
        <p className="text-lg text-muted max-w-2xl">
          Paste a Solana token. An agent pulls live CoinGecko data, writes a short research memo, and a deterministic verifier
          checks every figure against the logged API responses before the memo can be called verified.
        </p>
      </header>

      <Suspense fallback={<div className="h-32 bg-white border border-rule" />}>
        <App searchParams={searchParams} />
      </Suspense>

      <p className="text-sm">
        No wallet handy? See saved example receipts:{" "}
        {["bonk", "wif", "popcat"].map((n, i) => (
          <span key={n}>{i > 0 && " · "}<Link className="underline" href={`/e/${n}`}>{n.toUpperCase()}</Link></span>
        ))}
      </p>

      <section className="grid sm:grid-cols-3 gap-4 text-sm">
        <div className="border-t-2 border-ink pt-2">
          <h2 className="font-semibold">1. Every call is logged</h2>
          <p className="text-muted">Raw CoinGecko responses go into a ledger with the endpoint, parameters and timestamp.</p>
        </div>
        <div className="border-t-2 border-ink pt-2">
          <h2 className="font-semibold">2. Math happens in code</h2>
          <p className="text-muted">Holder share, liquidity ratios, price change and peer percentiles are computed in code, never by the model.</p>
        </div>
        <div className="border-t-2 border-ink pt-2">
          <h2 className="font-semibold">3. Nothing unverified passes</h2>
          <p className="text-muted">Each figure must resolve to a ledger path and match it. Failures trigger a rewrite, up to twice, then a red label.</p>
        </div>
      </section>

      <footer className="text-xs text-muted border-t border-rule pt-4 flex flex-wrap gap-4">
        <span>Data by <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></span>
        <span>Payments on Solana devnet</span>
        <span>Not financial advice</span>
      </footer>
    </main>
  );
}
