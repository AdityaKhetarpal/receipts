import { Suspense } from "react";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import { Nav, Footer } from "@/components/SiteChrome";
import { payConfig } from "@/lib/solana";

// A paid receipt link: /r/<payment signature>. The server re-checks the payment on-chain.
async function Receipt({ params }: { params: PageProps<"/r/[sig]">["params"] }) {
  await connection();
  const { sig } = await params;
  const { mode, priceUsdc } = payConfig();
  return <ReceiptsApp paymentMode={mode} priceUsdc={priceUsdc} initialSignature={sig} />;
}

export default function ReceiptPage({ params }: PageProps<"/r/[sig]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-brand">Paid receipt</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Your memo</h1>
        </div>
        <Suspense fallback={<div className="panel h-40 animate-pulse" />}>
          <Receipt params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
