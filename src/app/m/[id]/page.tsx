import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import MemoView from "@/components/MemoView";
import { Nav, Footer } from "@/components/SiteChrome";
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
        Saved memo from {bundle.createdAt.replace("T", " ").slice(0, 16)} UTC. The data is as CoinGecko returned it then; the verifier re-runs in your browser now.
      </p>
      <MemoView bundle={bundle} />
    </>
  );
}

export default function SavedMemoPage({ params }: PageProps<"/m/[id]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Saved memo</h1>
        <Suspense fallback={<div className="panel h-40 animate-pulse" />}>
          <Saved params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
