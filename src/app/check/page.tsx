import type { Metadata } from "next";
import ClaimChecker from "@/components/ClaimChecker";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";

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
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-[880px] px-5 sm:px-8 py-12 space-y-8">
        <header className="space-y-3">
          <Eyebrow>Check a claim</Eyebrow>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">Is that post about a Solana token true?</h1>
          <p className="text-lg text-muted max-w-2xl">
            Paste the post. We check every number in it against CoinGecko data from the moment it was posted, and show the source for each answer.
          </p>
        </header>
        <ClaimChecker />
      </main>
      <Footer />
    </>
  );
}
