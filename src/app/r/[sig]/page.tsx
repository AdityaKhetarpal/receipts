import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import ReceiptsApp from "@/components/ReceiptsApp";
import { payConfig } from "@/lib/solana";

// A paid receipt link: /r/<payment signature>. The server re-checks the payment on-chain.
async function Receipt({ params }: { params: PageProps<"/r/[sig]">["params"] }) {
  await connection();
  const { sig } = await params;
  const { mode, priceUsdc } = payConfig();
  return (
    <>
      <p className="font-mono text-xs text-muted break-all">Payment {sig}</p>
      <ReceiptsApp paymentMode={mode} priceUsdc={priceUsdc} initialSignature={sig} />
    </>
  );
}

export default function ReceiptPage({ params }: PageProps<"/r/[sig]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 space-y-6">
      <header>
        <Link href="/" className="text-xs uppercase tracking-[0.3em] text-muted">← Receipts</Link>
        <h1 className="text-2xl font-bold mt-2">Your memo</h1>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Receipt params={params} />
      </Suspense>
    </main>
  );
}
