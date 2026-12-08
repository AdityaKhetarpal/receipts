// GET /api/cron/watch  -> runs today's re-check for every active watch.
// Called once a day by Vercel Cron (vercel.json). Vercel sends
// "Authorization: Bearer $CRON_SECRET"; anything else is refused.
// ?id=<watchId> runs a single watch (same secret); add &force=1 to run it on the day it was bought, for testing.

import { allWatchIds } from "@/lib/records";
import { runWatchCheck, type CheckOutcome } from "@/lib/watch";

export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const q = new URL(req.url).searchParams;
  const one = q.get("id");
  const force = Boolean(one) && q.get("force") === "1";
  const ids = one ? [one] : await allWatchIds();
  const started = Date.now();
  const results: CheckOutcome[] = [];
  for (const id of ids) {
    if (Date.now() - started > 240_000) {
      results.push({ id, result: "skipped", reason: "Out of time in this run; next run picks it up." });
      continue;
    }
    results.push(await runWatchCheck(id, new Date(), { force }));
  }
  console.log(JSON.stringify({ cron: "watch", count: ids.length, results: results.map((r) => ({ id: r.id.slice(0, 8), result: r.result })) }));
  return Response.json({ count: ids.length, results });
}
