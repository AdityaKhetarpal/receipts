import type { Metadata } from "next";
import ClaimChecker from "@/components/ClaimChecker";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";

const TITLE = "Check a claim: is that Solana shill post true?";
const DESCRIPTION =
  "Paste a post about a Solana token. Every number in it is checked against CoinGecko data from when it was posted, with the source.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/check" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/check" },
  twitter: { title: TITLE, description: DESCRIPTION },
};

export default function CheckPage() {
  const { checkPriceUsdc } = payConfig();
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-[880px] px-5 sm:px-8 py-12 space-y-8">
        <header className="space-y-3">
          <Eyebrow>Check a claim</Eyebrow>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">Is that post about a Solana token true?</h1>
          <p className="text-lg text-muted max-w-2xl">
            Someone posts &ldquo;200k holders, dev holds 0%, LP burned&rdquo;. Paste that post here and find out which of its claims are real, using CoinGecko data from the moment it was posted.
          </p>
        </header>

        {/* What happens, and what you walk away with */}
        <section aria-label="How it works" className="grid gap-6 sm:grid-cols-[1fr_1.1fr]">
          <ol className="space-y-3 text-[15px]">
            {[
              ["Paste the post", "Add the link to the post on X if you have it, so we know when it was posted."],
              ["We pick out every claim", "Holder counts, dev holdings, volume, liquidity: anything that can be checked."],
              [`Pay ${checkPriceUsdc} USDC and get the answers`, "Each claim is checked against CoinGecko, with the source shown."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-3">
                <span className="grid place-items-center size-7 shrink-0 rounded-full bg-[#141414] text-white text-xs font-semibold">{i + 1}</span>
                <span><strong className="font-semibold">{t}.</strong> <span className="text-muted">{b}</span></span>
              </li>
            ))}
          </ol>
          <div className="card p-5">
            <p className="text-sm font-semibold">What you get for each claim</p>
            <ul className="mt-3 space-y-2.5 text-[15px]">
              <li className="flex gap-3 items-start"><span className="tag tag-ok shrink-0">True</span><span className="text-muted">It matches CoinGecko at the time of the post.</span></li>
              <li className="flex gap-3 items-start"><span className="tag tag-bad shrink-0">False</span><span className="text-muted">CoinGecko shows something else. You see the real figure.</span></li>
              <li className="flex gap-3 items-start"><span className="tag tag-mute shrink-0">Can&apos;t check</span><span className="text-muted">No data can prove it, like &ldquo;Binance listing soon&rdquo;.</span></li>
            </ul>
            <p className="mt-4 text-sm text-muted">Plus a link to share and a ready-made reply for X.</p>
          </div>
        </section>

        <ClaimChecker />
      </main>
      <Footer />
    </>
  );
}
