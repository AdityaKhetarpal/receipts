import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import ClaimChecker from "@/components/ClaimChecker";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";

const TITLE = "Check a claim: is that Solana shill post true?";
const DESCRIPTION =
  "Paste a post about a Solana token. Every number in it is checked against CoinGecko data from when it was posted, with the source.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/check" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/check", images: OG_IMAGES },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: OG_IMAGES },
};

export default function CheckPage() {
  const { checkPriceUsdc } = payConfig();
  return (
    <>
      <Nav />
      <PageHero eyebrow="Check a claim" title="Is that post about a Solana token true?">
        Someone posts &ldquo;200k holders, dev holds 0%, LP burned&rdquo;. Paste it here and see which claims are real, using CoinGecko data from the moment it was posted.
      </PageHero>
      <main className="flex-1 mx-auto w-full max-w-[880px] px-5 sm:px-8 py-12 space-y-8">
        {/* What happens, and what you walk away with */}
        <section aria-label="How it works" className="grid gap-4 sm:grid-cols-2 items-stretch">
          <div className="card p-5">
            <p className="text-sm font-semibold">How it works</p>
            <ol className="mt-3 space-y-2.5 text-[15px]">
            {[
              ["Paste the post", "Add the link to the post on X if you have it, so we know when it was posted."],
              ["We pick out every claim", "Holder counts, dev holdings, volume, liquidity: anything that can be checked."],
              [`Pay ${checkPriceUsdc} USDC and get the answers`, "Each claim is checked against CoinGecko, with the source shown."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-3 items-start">
                <span className="grid place-items-center size-6 shrink-0 rounded-md bg-[#141414] text-white font-mono text-xs font-semibold">{i + 1}</span>
                <span><strong className="font-semibold">{t}.</strong> <span className="text-muted">{b}</span></span>
              </li>
            ))}
            </ol>
          </div>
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
