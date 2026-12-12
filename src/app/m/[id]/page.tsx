import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PRIVATE_ROBOTS } from "@/lib/site";
import MemoView from "@/components/MemoView";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { loadMemo } from "@/lib/records";

// Any saved memo: a paid memo (id = payment signature) or a watch's daily check.
async function Saved({ params }: { params: PageProps<"/m/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const bundle = await loadMemo(id);
  if (!bundle) notFound();
  return (
    <>
      <p className="text-sm text-muted">
        Saved check from {bundle.createdAt.replace("T", " ").slice(0, 16)} UTC. The data is what CoinGecko returned then. The check runs again in your browser now.
      </p>
      <MemoView bundle={bundle} />
    </>
  );
}

export const metadata: Metadata = { title: "Token memo", robots: PRIVATE_ROBOTS };

export default function SavedMemoPage({ params }: PageProps<"/m/[id]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Saved memo</Eyebrow>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight">Token memo</h1>
        </div>
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Saved params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
