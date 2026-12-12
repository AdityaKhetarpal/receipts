import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import ClaimReport from "@/components/ClaimReport";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { loadCheck } from "@/lib/claims/run";

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";

export async function generateMetadata({ params }: PageProps<"/c/[id]">): Promise<Metadata> {
  const { id } = await params;
  const b = await loadCheck(id).catch(() => null);
  if (!b) return { title: "Check not found", robots: { index: false } };
  const title = `${b.counts.true} true, ${b.counts.false} false, ${b.counts.cant_check} can't check: a post about ${b.tokenSymbol ?? "a Solana token"}`;
  return { title, description: "Each claim in this post checked against CoinGecko data from when it was posted, with sources.", alternates: { canonical: `/c/${b.id}` }, openGraph: { title, url: `/c/${b.id}` }, twitter: { card: "summary_large_image", title } };
}

async function Saved({ params }: { params: PageProps<"/c/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const bundle = await loadCheck(id);
  if (!bundle) notFound();
  return <ClaimReport bundle={bundle} shareUrl={`${site}/c/${bundle.id}`} />;
}

export default function SavedCheckPage({ params }: PageProps<"/c/[id]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-[880px] px-5 sm:px-8 py-12 space-y-6">
        <Eyebrow>Check a claim</Eyebrow>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Claims in this post, checked</h1>
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Saved params={params} />
        </Suspense>
        <a className="btn-ghost" href="/check">Check another post</a>
      </main>
      <Footer />
    </>
  );
}
