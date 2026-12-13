import type { Metadata } from "next";
import { Nav, Footer } from "@/components/SiteChrome";
import { WhySection, WhatSection, HowSection, BreakSection, DataSection } from "@/components/Sections";

const TITLE = "How it works: every number matched to CoinGecko";
const DESCRIPTION = "How Proof of Post fetches CoinGecko data, calculates risks in code and checks every figure before you see it.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/how" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/how" },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1 pt-10">
        <h1 className="sr-only">How it works</h1>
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
