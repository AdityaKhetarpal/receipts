// POST /api/check/preview { text, url?, postedAt?, token? }
// Free and fast: finds the claims and the token before anyone pays,
// so the user sees what will be checked (and picks the token if the post has no address).

import { claimExtractor, findClaims, resolvePost, suggestTokens, type CheckInput } from "@/lib/claims/run";
import { postHash } from "@/lib/claims/post";
import { payConfig, priceFor } from "@/lib/solana";

export const maxDuration = 60;

export async function POST(req: Request) {
  const input = (await req.json().catch(() => ({}))) as CheckInput;
  const post = resolvePost(input);
  if ("error" in post) return Response.json({ error: post.error }, { status: 400 });
  const { claims, extractor } = await findClaims(post.text);
  const candidates = post.token ? [] : await suggestTokens(post.text).catch(() => []);
  const cfg = payConfig();
  return Response.json({
    post,
    claims,
    extractor,
    plannedExtractor: claimExtractor(),
    candidates,
    hash: postHash(post.text),
    payment: cfg.mode === "off" ? null : { amount: priceFor("check"), cluster: cfg.cluster },
  });
}
