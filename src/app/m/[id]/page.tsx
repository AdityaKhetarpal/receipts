import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PRIVATE_ROBOTS } from "@/lib/site";
import MemoView from "@/components/MemoView";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { loadMemo } from "@/lib/records";

// Any saved memo: a paid memo (id = payment signature) or a watch's daily check.
async function Saved({ params }: { params: PageProps<"/m/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const bundle = await loadMemo(id);
  if (!bundle) notFound();
  return (
    <>
      <MemoView bundle={bundle} />
      <p className="text-sm text-muted">
        A saved check. The figures are what CoinGecko returned at {bundle.createdAt.replace("T", " ").slice(0, 16)} UTC.
      </p>
    </>
  );
}

export const metadata: Metadata = { title: "Token memo", robots: PRIVATE_ROBOTS };

export default function SavedMemoPage({ params }: PageProps<"/m/[id]">) {
  return (
    <>
      <Nav />
      <PageHero eyebrow="Saved memo" title="Token memo" compact>Every figure re-verified in your browser.</PageHero>
      <main className="relative flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 -mt-14 pb-10 space-y-6">
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Saved params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
