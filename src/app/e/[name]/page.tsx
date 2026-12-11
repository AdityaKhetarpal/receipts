import { notFound } from "next/navigation";
import ExampleReceipt from "@/components/ExampleReceipt";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { EXAMPLES } from "@/lib/examples";

// Example tokens (src/lib/examples.json): a saved memo, or a "run it live" link if none is saved yet. Anything else is a 404.
export function generateStaticParams() {
  return EXAMPLES.map((s) => ({ name: s.slug }));
}

export default async function ExamplePage({ params }: PageProps<"/e/[name]">) {
  const { name } = await params;
  const saved = EXAMPLES.find((s) => s.slug === name);
  if (!saved) notFound();
  const title = `${saved.name} (${saved.symbol})`;
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Saved memo</Eyebrow>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight">{title}</h1>
        </div>
        <ExampleReceipt name={name} />
      </main>
      <Footer />
    </>
  );
}
