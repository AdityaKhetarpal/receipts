// The newest paid memos, one per token, for the home page's Recently checked row.
// Served from Vercel's edge cache (one minute fresh, ten minutes stale-while-revalidate),
// so the row fills in at once and the store is read at most about once a minute.
import { recentChecks } from "@/lib/recent";

export async function GET() {
  const items = await recentChecks(8).catch(() => []);
  return Response.json({ items }, {
    headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=600" },
  });
}
