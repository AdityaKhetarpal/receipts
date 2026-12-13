import type { Metadata } from "next";
import { Nav, Footer } from "@/components/SiteChrome";
import { PricingSection } from "@/components/Sections";

const TITLE = "Pricing";
const DESCRIPTION = "Pay per memo in USDC on Solana. No account, no subscription.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/pricing" },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1 pt-10">
        <h1 className="sr-only">Pricing</h1>
        <PricingSection />
      </main>
      <Footer />
    </>
  );
}
