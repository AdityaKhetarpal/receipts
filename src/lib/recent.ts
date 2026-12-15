// "Recently checked": the newest paid memos, one per token, read from the wallet pointers
// that saveMemo writes (wallets/<payer>/memos/<stamp>__<token>__<kind>__<memoId>.json).
// Only the token, its verdict and the time go out; never who paid.
import { listPaths } from "./store";
import { loadMemo } from "./records";
import { Ledger } from "./ledger";
import { exampleByAddress } from "./examples";

export interface RecentItem {
  href: string;
  name: string;
  symbol: string;
  logo?: string;
  checkedAt: string;
  rating?: string;
}

const LOGO_OK = /^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//;
const unstamp = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`;

export async function recentChecks(limit = 8): Promise<RecentItem[]> {
  const rows = await listPaths("wallets/").catch(() => []);
  const picks: { stamp: string; token: string; id: string }[] = [];
  const seen = new Set<string>();
  const parsed = rows
    .map((r) => r.pathname.match(/\/memos\/(\d{8}T\d{6}Z)__([1-9A-HJ-NP-Za-km-z]{32,44})__(memo|watch)__([A-Za-z0-9-]{8,120})\.json$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .sort((a, b) => b[1].localeCompare(a[1]));
  for (const m of parsed) {
    // Tokens with a saved example are shown from that example, which is re-run on a schedule and fresher.
    if (seen.has(m[2]) || exampleByAddress(m[2])?.saved) continue;
    seen.add(m[2]);
    picks.push({ stamp: m[1], token: m[2], id: m[4] });
    if (picks.length >= limit) break;
  }
  const items = await Promise.all(picks.map(async (p) => {
    const bundle = await loadMemo(p.id).catch(() => null);
    if (!bundle || bundle.status !== "verified") return null;
    const ledger = new Ledger(bundle.ledger);
    const info = ledger.byRole("info")?.response as { data?: { attributes?: { name?: string; symbol?: string; image_url?: string } } } | undefined;
    const a = info?.data?.attributes;
    const logo = a?.image_url && LOGO_OK.test(a.image_url) && !a.image_url.includes("missing") ? a.image_url : undefined;
    return {
      href: `/m/${p.id}`,
      name: a?.name ?? "Token",
      symbol: (a?.symbol ?? "").toUpperCase(),
      logo,
      checkedAt: bundle.createdAt ?? unstamp(p.stamp),
      rating: bundle.memo?.verdict?.rating,
    } satisfies RecentItem;
  }));
  return items.filter((i): i is NonNullable<typeof i> => i !== null);
}
