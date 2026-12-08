import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PRIVATE_ROBOTS } from "@/lib/site";
import WatchTimeline from "@/components/WatchTimeline";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { loadWatch } from "@/lib/records";

// One watch: the token, and each daily re-check with what changed and any flags.
async function Watch({ params }: { params: PageProps<"/w/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const w = await loadWatch(id);
  if (!w) notFound();
  return <WatchTimeline meta={w.meta} checks={w.checks} now={new Date().toISOString()} />;
}

export const metadata: Metadata = { title: "Token watch", robots: PRIVATE_ROBOTS };

export default function WatchPage({ params }: PageProps<"/w/[id]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Daily watch</Eyebrow>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight">Token watch</h1>
          <p className="mt-2 text-muted">The agent checks this token again every day and shows what changed.</p>
        </div>
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Watch params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
