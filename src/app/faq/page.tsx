import type { Metadata } from "next";
import { Nav, Footer } from "@/components/SiteChrome";
import { FaqSection, FAQ } from "@/components/Sections";

const TITLE = "FAQ";
const DESCRIPTION = "Answers about how Proof of Post writes and checks its memos.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/faq" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/faq" },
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
      <main className="flex-1 pt-10">
        <h1 className="sr-only">Questions</h1>
        <FaqSection />
      </main>
      <Footer />
    </>
  );
}
