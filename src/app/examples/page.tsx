import type { Metadata } from "next";
import { Nav, Footer } from "@/components/SiteChrome";
import { ExamplesSection } from "@/components/Sections";

const TITLE = "Example memos";
const DESCRIPTION = "Finished Proof of Post memos for real Solana tokens. Free to open, no wallet needed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/examples" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/examples" },
};

export default function Page() {
  return (
    <>
      <Nav />
      <main className="flex-1 pt-10">
        <h1 className="sr-only">Example memos</h1>
        <ExamplesSection />
      </main>
      <Footer />
    </>
  );
}
