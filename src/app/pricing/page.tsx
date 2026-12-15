import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { PricingSection } from "@/components/Sections";

const TITLE = "Pricing";
const DESCRIPTION = "Pay per memo in USDC on Solana. No account, no subscription.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/pricing", images: OG_IMAGES },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1">
        <PageHero eyebrow="Pricing" title="Pay per memo" compact>
          No account, no subscription. Pay with any Solana wallet, a Solana Pay QR code or a Blink. Test USDC on devnet for now.
        </PageHero>
        <PricingSection />
      </main>
      <Footer />
    </>
  );
}
