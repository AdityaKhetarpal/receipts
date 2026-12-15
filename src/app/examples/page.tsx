import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { ExamplesSection } from "@/components/Sections";

const TITLE = "Example memos";
const DESCRIPTION = "Finished Proof of Post memos for real Solana tokens. Free to open, no wallet needed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/examples" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/examples", images: OG_IMAGES },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1">
        <PageHero eyebrow="Examples" title="Open a finished memo">Real saved checks of memecoins, majors and tokenized stocks on Solana.</PageHero>
        <ExamplesSection />
      </main>
      <Footer />
    </>
  );
}
