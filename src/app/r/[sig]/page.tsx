import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PRIVATE_ROBOTS } from "@/lib/site";
import ReceiptsApp from "@/components/ReceiptsApp";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";

// A paid receipt link: /r/<payment signature>. The server re-checks the payment on-chain.
async function Receipt({ params }: { params: PageProps<"/r/[sig]">["params"] }) {
  await connection();
  const { sig } = await params;
  const { mode, priceUsdc } = payConfig();
  return <ReceiptsApp paymentMode={mode} priceUsdc={priceUsdc} initialSignature={sig} />;
}

export const metadata: Metadata = { title: "Your memo", robots: PRIVATE_ROBOTS };

export default function ReceiptPage({ params }: PageProps<"/r/[sig]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Paid memo</Eyebrow>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight">Your memo</h1>
          <p className="mt-2 text-muted">We check your payment on Solana first, then the agent fetches the data and writes the memo.</p>
        </div>
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Receipt params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
