// Reading the post itself: its time (from the X post id) and the token it names.

import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

// X (Twitter) post ids are "snowflakes": the top bits are milliseconds since
// 2010-11-04T01:42:54.657Z. So the link alone tells us when the post was made,
// with no X API. https://github.com/twitter-archive/snowflake
const TWITTER_EPOCH_MS = BigInt(1288834974657);

export function postIdFromUrl(url: string): string | null {
  const m = url.trim().match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[^/]+\/status(?:es)?\/(\d{6,25})/i);
  return m ? m[1] : null;
}

export function timeFromPostId(id: string): string | null {
  if (!/^\d{6,25}$/.test(id)) return null;
  const ms = (BigInt(id) >> BigInt(22)) + TWITTER_EPOCH_MS;
  const d = new Date(Number(ms));
  // Snowflake ids started in Nov 2010; anything outside 2010..now+1 day is not a real post id.
  if (d.getTime() < Date.UTC(2010, 10, 4) || d.getTime() > Date.now() + 86_400_000) return null;
  return d.toISOString();
}

const isMint = (s: string) => {
  try {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
};

/** Solana addresses written in the post (a "CA: ..." line, a pump.fun or dexscreener link). */
export function mintsInText(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)) {
    if (isMint(m[0])) found.add(m[0]);
  }
  return [...found];
}

/** "$BONK" style tickers in the post, used only to suggest tokens when no address is given. */
export function tickersInText(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/(?:^|[\s(])\$([A-Za-z][A-Za-z0-9]{1,14})\b/g)) found.add(m[1].toUpperCase());
  return [...found];
}

/** Short stable hash of the post text, used in the payment memo so a payment is tied to one post. */
export function postHash(text: string): string {
  return createHash("sha256").update(text.trim().replace(/\s+/g, " ")).digest("hex").slice(0, 16);
}

export { isMint };
