"use client";

// Shows a saved receipt bundle from /public/examples. These are real past runs
// (real CoinGecko responses, real timestamps), re-verified live in the browser.
import { useEffect, useState } from "react";
import MemoView from "./MemoView";
import type { ReceiptBundle } from "@/lib/run";

export default function ExampleReceipt({ name }: { name: string }) {
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/examples/${encodeURIComponent(name)}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Example not found."))))
      .then(setBundle)
      .catch((e) => setError(e.message));
  }, [name]);
  if (error) return <p className="text-bad">{error}</p>;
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
