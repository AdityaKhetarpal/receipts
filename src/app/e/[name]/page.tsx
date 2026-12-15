import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/site";
import { notFound } from "next/navigation";
import ExampleReceipt from "@/components/ExampleReceipt";
import { Nav, Footer, PageHero } from "@/components/SiteChrome";
import { SAVED } from "@/components/answers";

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
  return { title, description, alternates: { canonical: `/e/${saved.slug}` }, openGraph: { title, description, url: `/e/${saved.slug}`, images: OG_IMAGES } };
}

export default async function ExamplePage({ params }: PageProps<"/e/[name]">) {
  const { name } = await params;
  const saved = SAVED.find((s) => s.slug === name);
  if (!saved) notFound();
  const title = `${saved.name} (${saved.label})`;
  return (
    <>
      <Nav />
      <PageHero eyebrow="Saved memo" title={title} compact>A real past check, re-verified in your browser.</PageHero>
      <main className="relative flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 -mt-14 pb-10 space-y-6">
        <ExampleReceipt name={name} />
      </main>
      <Footer />
    </>
  );
}
