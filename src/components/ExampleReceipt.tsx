"use client";

// Shows a saved receipt bundle from /public/examples. These are real past runs
// (real CoinGecko responses, real timestamps), re-verified live in the browser.
import { useEffect, useState } from "react";
import Link from "next/link";
import MemoView from "./MemoView";
import type { ReceiptBundle } from "@/lib/run";
import { exampleBySlug } from "@/lib/examples";

export default function ExampleReceipt({ name }: { name: string }) {
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/examples/${encodeURIComponent(name)}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Example not found."))))
      .then(setBundle)
      .catch((e) => setError(e.message));
  }, [name]);
  if (error) {
    // An example token with no saved receipt yet: offer a live run instead of a dead end.
    const ex = exampleBySlug(name);
    if (ex) return (
      <p className="text-sm text-muted">
        No saved receipt for {ex.name} ({ex.symbol}) yet.{" "}
        <Link href={`/?token=${ex.address}`} className="text-brand hover:underline">Run it live</Link>.
      </p>
    );
    return <p className="text-bad">{error}</p>;
  }
  if (!bundle) return <div className="panel h-40 animate-pulse" />;
  return (
    <>
      <p className="text-sm text-muted">
        Saved run from {bundle.createdAt.replace("T", " ").slice(0, 16)} UTC. The data is as CoinGecko returned it then; the verifier re-runs in your browser now.
      </p>
      <MemoView bundle={bundle} />
    </>
  );
}
