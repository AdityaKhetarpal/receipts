import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ExampleReceipt from "@/components/ExampleReceipt";
import { Nav, Footer, Eyebrow } from "@/components/SiteChrome";
import { SAVED } from "@/components/answers";
import TokenLogo from "@/components/TokenLogo";

// Saved checks that ship with the site (public/examples). Anything else is a 404.
export function generateStaticParams() {
  return SAVED.map((s) => ({ name: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/e/[name]">): Promise<Metadata> {
  const { name } = await params;
  const saved = SAVED.find((s) => s.slug === name);
  if (!saved) return { title: "Memo not found", robots: { index: false } };
  const title = `${saved.name} (${saved.label}) memo, every figure sourced`;
  const description = `A saved ${saved.label} memo: price, liquidity, holders, top-10 share, mint and freeze authority, each figure linked to the CoinGecko data behind it.`;
  return { title, description, alternates: { canonical: `/e/${saved.slug}` }, openGraph: { title, description, url: `/e/${saved.slug}` } };
}

export default async function ExamplePage({ params }: PageProps<"/e/[name]">) {
  const { name } = await params;
  const saved = SAVED.find((s) => s.slug === name);
  if (!saved) notFound();
  const title = `${saved.name} (${saved.label})`;
  return (
    <>
      <Nav />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-6">
        <div>
          <Eyebrow>Saved memo</Eyebrow>
          <h1 className="mt-1 flex items-center gap-3 text-3xl sm:text-4xl font-bold tracking-tight"><TokenLogo src={saved.logo} symbol={saved.label} size={40} /><span>{title}</span></h1>
        </div>
        <ExampleReceipt name={name} />
      </main>
      <Footer />
    </>
  );
}
