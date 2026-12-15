import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { WhySection, WhatSection, HowSection, BreakSection, DataSection } from "@/components/Sections";

const TITLE = "How it works: every number matched to CoinGecko";
const DESCRIPTION = "How Proof of Post fetches CoinGecko data, calculates risks in code and checks every figure before you see it.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/how" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/how", images: OG_IMAGES },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1">
        <PageHero eyebrow="How it works" title="Why you can trust the numbers">
          Where the data comes from, how each figure is checked, and how to test it yourself.
        </PageHero>
        <div className="h-10 sm:h-14" />
        <WhySection />
        <WhatSection />
        <HowSection />
        <BreakSection />
        <DataSection />
      </main>
      <Footer />
    </>
  );
}
