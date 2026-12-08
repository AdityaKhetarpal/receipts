import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Nav, Footer } from "@/components/SiteChrome";
import { walletMemos, walletWatches } from "@/lib/records";
import { isSolanaAddress } from "@/lib/run";

// Everything one wallet has paid for. The wallet is the login: payments are
// public on Solana, so this page shows nothing that is not already on-chain.
const when = (iso: string) => `${iso.replace("T", " ").slice(0, 16)} UTC`;
const KIND = { memo: "Memo", watch: "Memo + watch", check: "Daily check" } as const;

async function Wallet({ params }: { params: PageProps<"/wallet/[address]">["params"] }) {
  await connection();
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();
  const [memos, watches] = await Promise.all([walletMemos(address), walletWatches(address)]);
  return (
    <div className="space-y-6" data-wallet>
      <p className="font-mono text-sm break-all text-muted">{address}</p>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Watches</h2>
        {watches.length ? (
          <ul className="space-y-1">
            {watches.map((w) => (
              <li key={w.id}><a className="underline" href={`/w/${w.id}`}>{w.token}</a> · since {when(w.createdAt)}</li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No watches yet.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Memos</h2>
        {memos.length ? (
          <ul className="space-y-1">
            {memos.map((m) => (
              <li key={m.memoId}><a className="underline" href={`/m/${m.memoId}`}>{KIND[m.kind]} · {m.token}</a> · {when(m.createdAt)}</li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No memos from this wallet yet.</p>}
      </section>
    </div>
  );
}

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Your memos</h1>
        <Suspense fallback={<div className="panel h-40 animate-pulse" />}>
          <Wallet params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
