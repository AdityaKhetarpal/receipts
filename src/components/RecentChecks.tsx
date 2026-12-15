"use client";

// Home page "Recently checked": tokens people checked lately, so nobody pays to re-run the same one.
// The saved examples show straight away (they ship with the page); the newest paid memos are fetched
// from /api/recent (edge-cached) and slot in ahead of them. Each card opens the saved memo; Next.js
// prefetches it, so it opens without a wait.
import Link from "next/link";
import { useEffect, useState } from "react";
import TokenLogo from "./TokenLogo";
import { RATING, SAVED } from "./answers";

type Item = { href: string; name: string; symbol: string; logo?: string; checkedAt?: string; rating?: string };

const MAX = 8;
const EXAMPLES: Item[] = SAVED.map((s) => ({ href: `/e/${s.slug}`, name: s.name, symbol: s.label, logo: s.logo }));

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

const TONE: Record<string, string> = {
  ok: "text-[#1f7a4d] bg-[#e7f5ec]",
  warn: "text-[#8a5a00] bg-[#fbf1dc]",
  bad: "text-[#b3261e] bg-[#fbe7e5]",
  mute: "text-muted bg-black/5",
};

export default function RecentChecks() {
  const [live, setLive] = useState<Item[]>([]);

  useEffect(() => {
    const ctl = new AbortController();
    fetch("/api/recent", { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j: { items?: Item[] }) => setLive(Array.isArray(j.items) ? j.items : []))
      .catch(() => {});
    return () => ctl.abort();
  }, []);

  const have = new Set(live.map((i) => i.symbol));
  const items = [...live, ...EXAMPLES.filter((e) => !have.has(e.symbol))].slice(0, MAX);

  return (
    <section aria-labelledby="recent-h" className="mx-auto max-w-[1180px] px-5 sm:px-8 pt-16 sm:pt-20">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="recent-h" className="text-[22px] sm:text-[26px] font-semibold tracking-tight">Recently checked</h2>
          <p className="mt-1 text-sm text-muted">Open a saved memo instead of running the same token again.</p>
        </div>
        <Link href="/examples" className="hidden sm:inline text-sm font-semibold text-acc">All examples →</Link>
      </div>
      <ul className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
        {items.map((i) => {
          const r = i.rating ? RATING[i.rating as keyof typeof RATING] : undefined;
          return (
            <li key={i.href}>
              <Link href={i.href} prefetch className="card p-4 h-full flex flex-col gap-3 hover:shadow-[inset_0_0_0_1.5px_var(--acc-2)] transition-shadow">
                <span className="flex items-center gap-2.5 min-w-0">
                  <TokenLogo src={i.logo} symbol={i.symbol || i.name} size={28} />
                  <span className="min-w-0">
                    <span className="block font-semibold leading-tight truncate">{i.symbol || i.name}</span>
                    <span className="block text-xs text-muted truncate">{i.name}</span>
                  </span>
                </span>
                <span className="mt-auto flex items-center justify-between gap-2 text-xs">
                  {r ? <span className={`rounded-full px-2 py-0.5 font-semibold ${TONE[r.tone]}`}>{r.label}</span> : <span className="text-muted">Saved example</span>}
                  {i.checkedAt && <span className="text-muted whitespace-nowrap" suppressHydrationWarning>{ago(i.checkedAt)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
