import { Suspense } from "react";
import ExampleReceipt from "@/components/ExampleReceipt";
import { Nav, Footer } from "@/components/SiteChrome";

async function Example({ params }: { params: PageProps<"/e/[name]">["params"] }) {
  const { name } = await params;
  return <ExampleReceipt name={name} />;
}

export default function ExamplePage({ params }: PageProps<"/e/[name]">) {
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-brand">Saved example</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Example receipt</h1>
        </div>
        <Suspense fallback={<div className="panel h-40 animate-pulse" />}>
          <Example params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
