import { Suspense } from "react";
import Link from "next/link";
import ExampleReceipt from "@/components/ExampleReceipt";

async function Example({ params }: { params: PageProps<"/e/[name]">["params"] }) {
  const { name } = await params;
  return <ExampleReceipt name={name} />;
}

export default function ExamplePage({ params }: PageProps<"/e/[name]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 space-y-6">
      <header>
        <Link href="/" className="text-xs uppercase tracking-[0.3em] text-muted">← Receipts</Link>
        <h1 className="text-2xl font-bold mt-2">Example receipt</h1>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Example params={params} />
      </Suspense>
    </main>
  );
}
