import Link from "next/link";
import type { Metadata } from "next";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 sm:px-6 py-20 space-y-4">
        <Eyebrow>Not found</Eyebrow>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">We couldn&apos;t find that page.</h1>
        <p className="text-muted">The link may be wrong, or the memo was never saved. You can check a token from the home page, or open a saved memo.</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href="/" className="btn">Check a token</Link>
          <Link href="/e/bonk" className="btn-ghost">Open a saved memo</Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
