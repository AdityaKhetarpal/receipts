import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import WatchTimeline from "@/components/WatchTimeline";
import { Nav, Footer } from "@/components/SiteChrome";
import { loadWatch } from "@/lib/records";

// One watch: the token, and each daily re-check with what changed and any flags.
async function Watch({ params }: { params: PageProps<"/w/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const w = await loadWatch(id);
  if (!w) notFound();
  return <WatchTimeline meta={w.meta} checks={w.checks} now={new Date().toISOString()} />;
}

export default function WatchPage({ params }: PageProps<"/w/[id]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Token watch</h1>
        <Suspense fallback={<div className="panel h-40 animate-pulse" />}>
          <Watch params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
