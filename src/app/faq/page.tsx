import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { FaqSection, FAQ } from "@/components/Sections";

const TITLE = "FAQ";
const DESCRIPTION = "Answers about how Proof of Post writes and checks its memos.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/faq" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/faq", images: OG_IMAGES },
};

// The FAQ entries are the same array the page renders, so the markup can't drift from what visitors see.
const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
}).replace(/</g, "\\u003c");

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      <Nav />
      <main className="flex-1">
        <PageHero eyebrow="FAQ" title="Questions, answered">
          Something else? <a className="underline underline-offset-4 text-white" href="https://github.com/AdityaKhetarpal/receipts/issues" target="_blank" rel="noreferrer">Open an issue on GitHub</a>.
        </PageHero>
        <FaqSection />
      </main>
      <Footer />
    </>
  );
}
