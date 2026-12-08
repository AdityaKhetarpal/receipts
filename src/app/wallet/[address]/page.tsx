import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PRIVATE_ROBOTS } from "@/lib/site";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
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
      <section className="card p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-semibold">Watches</h2>
        {watches.length ? (
          <ul className="divide-y divide-line">
            {watches.map((w) => (
              <li key={w.id} className="py-2.5 break-all"><a className="font-semibold text-brand underline" href={`/w/${w.id}`}>{w.token}</a> · since {when(w.createdAt)}</li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No watches yet. A watch re-checks a token every day for a week. <Link className="underline" href="/#top">Start one from the home page</Link>.</p>}
      </section>
      <section className="card p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-semibold">Memos</h2>
        {memos.length ? (
          <ul className="divide-y divide-line">
            {memos.map((m) => (
              <li key={m.memoId} className="py-2.5 break-all"><a className="font-semibold text-brand underline" href={`/m/${m.memoId}`}>{KIND[m.kind]} · {m.token}</a> · {when(m.createdAt)}</li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No memos from this wallet yet. <Link className="underline" href="/#top">Paste a token on the home page</Link> to get your first one.</p>}
      </section>
    </div>
  );
}

export const metadata: Metadata = { title: "Your memos", robots: PRIVATE_ROBOTS };

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Wallet</Eyebrow>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight">Your memos</h1>
        </div>
        <Suspense fallback={<div className="card-soft h-40 animate-pulse" />}>
          <Wallet params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
