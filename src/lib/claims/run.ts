// The "Check a claim" agent loop:
//   read the post (time from the X link, token from the text)
//   -> find claims (rules, plus Gemini when a key is set)
//   -> fetch CoinGecko data at the post's time
//   -> judge every claim in code -> save a shareable result.

import { randomBytes } from "node:crypto";
import { cgGet, ok } from "../coingecko";
import { Ledger, resolvePath } from "../ledger";
import { getJSON, putJSON } from "../store";
import { collectForClaims } from "./collect";
import { extractWithGemini, guard } from "./extract-llm";
import { extractWithRules, parseNumber } from "./extract-rules";
import { countVerdicts, judgeClaims } from "./judge";
import { isMint, mintsInText, postIdFromUrl, tickersInText, timeFromPostId } from "./post";
import type { CheckBundle, ExtractedClaim, ResolvedPost } from "./types";

export const MAX_POST_CHARS = 4000;

export interface CheckInput {
  text: string;
  /** Claims from /api/check/preview. Re-checked against the post (guard), so a client can't add its own. */
  claims?: ExtractedClaim[] | null;
  url?: string | null;
  postedAt?: string | null; // ISO, used when no X link is given
  token?: string | null;    // Solana mint, when the post has none or several
}

export interface TokenCandidate {
  address: string;
  name: string;
  symbol: string;
  liquidityUsd: number | null;
  pool: string;
}

export type CheckEvent =
  | { type: "step"; message: string }
  | { type: "need_token"; reason: string; candidates: TokenCandidate[] }
  | { type: "claims"; claims: ExtractedClaim[]; extractor: string }
  | { type: "done"; bundle: CheckBundle }
  | { type: "error"; message: string };

export function resolvePost(input: CheckInput): ResolvedPost | { error: string } {
  const text = (input.text ?? "").trim();
  if (!text) return { error: "Paste the post's text first." };
  if (text.length > MAX_POST_CHARS) return { error: `That's longer than ${MAX_POST_CHARS} characters. Paste just the post.` };

  const url = input.url?.trim() || null;
  let postId: string | null = null;
  let postedAt: string | null = null;
  let postedAtSource: ResolvedPost["postedAtSource"] = null;
  if (url) {
    postId = postIdFromUrl(url);
    if (!postId) return { error: "That link isn't an X post link (it should look like x.com/name/status/123...)." };
    postedAt = timeFromPostId(postId);
    if (!postedAt) return { error: "We couldn't read a time from that post link. Check the link, or type the post time below instead." };
    postedAtSource = "post_id";
  } else if (input.postedAt) {
    const t = Date.parse(input.postedAt);
    if (Number.isNaN(t)) return { error: "That post time isn't a valid date. Use the form 2026-12-08 14:30 (UTC)." };
    if (t > Date.now() + 60_000) return { error: "That post time is in the future. Check the date and time, in UTC." };
    postedAt = new Date(t).toISOString();
    postedAtSource = "user";
  }

  let token: string | null = null;
  let tokenSource: ResolvedPost["tokenSource"] = null;
  if (input.token?.trim()) {
    if (!isMint(input.token.trim())) return { error: "That token address isn't a valid Solana address. It should be 32 to 44 letters and numbers." };
    token = input.token.trim();
    tokenSource = "user";
  } else {
    const mints = mintsInText(text);
    if (mints.length === 1) {
      token = mints[0];
      tokenSource = "post";
    }
  }
  return { text, url, postId, postedAt, postedAtSource, token, tokenSource };
}

/** Tickers are not unique on Solana, so a ticker only produces suggestions; the user picks. */
export async function suggestTokens(text: string): Promise<TokenCandidate[]> {
  const out = new Map<string, TokenCandidate>();
  const mints = mintsInText(text);
  if (mints.length > 1) {
    const ledger = new Ledger();
    await Promise.all(mints.slice(0, 5).map((m) => cgGet(ledger, `t:${m}`, "/onchain/networks/{network}/tokens/{address}", { network: "solana", address: m })));
    for (const e of ledger.entries) {
      if (e.kind !== "api" || !ok(e)) continue;
      const a = resolvePath(e.response, "data.attributes") as { address: string; name: string; symbol: string; total_reserve_in_usd?: string };
      out.set(a.address, { address: a.address, name: a.name, symbol: a.symbol, liquidityUsd: null, pool: "" });
    }
  }
  for (const ticker of tickersInText(text).slice(0, 2)) {
    const ledger = new Ledger();
    const e = await cgGet(ledger, "search", "/onchain/search/pools", {}, { query: ticker, network: "solana", include: "base_token" });
    if (!ok(e)) continue;
    const pools = (resolvePath(e.response, "data") as { attributes: { address: string; reserve_in_usd?: string }; relationships?: { base_token?: { data?: { id?: string } } } }[]) ?? [];
    const included = (resolvePath(e.response, "included") as { id: string; attributes: { address: string; name: string; symbol: string } }[]) ?? [];
    for (const p of pools) {
      const tokenId = p.relationships?.base_token?.data?.id;
      const t = included.find((i) => i.id === tokenId);
      if (!t || out.has(t.attributes.address)) continue;
      if (t.attributes.symbol.toUpperCase() !== ticker) continue;
      out.set(t.attributes.address, {
        address: t.attributes.address,
        name: t.attributes.name,
        symbol: t.attributes.symbol,
        liquidityUsd: p.attributes.reserve_in_usd ? Number(p.attributes.reserve_in_usd) : null,
        pool: p.attributes.address,
      });
    }
  }
  return [...out.values()].sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0)).slice(0, 6);
}

export function claimExtractor(): "rules" | "gemini" {
  const e = process.env.CLAIM_EXTRACTOR;
  if (e === "rules" || e === "gemini") return e;
  return process.env.GEMINI_API_KEY ? "gemini" : "rules";
}

/** Rules always run. Gemini's extra finds are added when they don't overlap a rule's claim. */
export async function findClaims(text: string, send: (e: CheckEvent) => void = () => {}): Promise<{ claims: ExtractedClaim[]; extractor: string }> {
  const rules = extractWithRules(text);
  if (claimExtractor() !== "gemini") return { claims: rules, extractor: "rules" };
  try {
    const llm = await extractWithGemini(text);
    const merged = [...rules];
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
    for (const c of llm.claims) {
      const q = norm(c.quote);
      const clash = merged.some((r) => r.kind === c.kind || norm(r.quote).includes(q) || q.includes(norm(r.quote)));
      if (!clash) merged.push(c);
    }
    return { claims: merged.map((c, i) => ({ ...c, id: `k${i + 1}` })), extractor: `rules + ${llm.model}` };
  } catch (err) {
    console.error("gemini extract failed", err);
    send({ type: "step", message: "Gemini was unavailable, so only the built-in claim rules were used" });
    return { claims: rules, extractor: "rules" };
  }
}

/** Claims sent back by the browser must still pass the same guard as the LLM's claims. */
export function guardGiven(text: string, claims: ExtractedClaim[]): ExtractedClaim[] {
  const raw = claims.slice(0, 40).map((c) => ({
    kind: c.kind,
    quote: String(c.quote ?? ""),
    value: typeof c.value === "number" && Number.isFinite(c.value) ? c.value : null,
    comparator: (["approx", "at_least", "at_most"].includes(c.comparator) ? c.comparator : "approx") as ExtractedClaim["comparator"],
    windowHours: typeof c.windowHours === "number" && [1, 24, 168].includes(c.windowHours) ? c.windowHours : null,
    topic: typeof c.topic === "string" ? c.topic.slice(0, 60) : null,
  }));
  const valid = raw.filter((c) => KIND_SET.has(c.kind));
  // The stated number must be the number written in the quote, so a tampered value is dropped.
  return guard(text, valid as Parameters<typeof guard>[1]).filter((c) => {
    if (c.value === null) return true;
    const m = c.quote.match(/\$?\s?(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(?:k|m|mm|b|bn|thousand|million|billion)?\b/i);
    if (!m) return c.kind === "lp_locked_pct" && c.value === 100;
    const n = parseNumber(m[0].trim());
    if (n === null) return false;
    const same = (x: number) => Math.abs(x - (c.value as number)) <= 1e-9 * Math.max(1, Math.abs(x));
    return same(n) || (c.kind === "price_change_pct" && same((n - 1) * 100));
  });
}
const KIND_SET = new Set<string>(["holders", "top10_pct", "mint_renounced", "freeze_revoked", "authorities_renounced", "liquidity_usd", "lp_locked_pct", "market_cap_usd", "fdv_usd", "price_usd", "price_change_pct", "volume_24h_usd", "dev_holding_pct", "on_coingecko", "unsupported"]);

export const newCheckId = () => `c${randomBytes(9).toString("base64url")}`;
const idOk = (s: string) => /^[A-Za-z0-9_-]{8,120}$/.test(s);

export async function saveCheck(bundle: CheckBundle) {
  await putJSON(`checks/${bundle.id}.json`, bundle);
}
export async function loadCheck(id: string): Promise<CheckBundle | null> {
  if (!idOk(id)) return null;
  return getJSON<CheckBundle>(`checks/${id}.json`);
}

export async function runCheck(
  input: CheckInput,
  send: (e: CheckEvent) => void,
  opts: { id?: string; payment?: CheckBundle["payment"]; now?: Date } = {},
): Promise<CheckBundle | null> {
  const post = resolvePost(input);
  if ("error" in post) {
    send({ type: "error", message: post.error });
    return null;
  }

  let found: { claims: ExtractedClaim[]; extractor: string };
  const given = Array.isArray(input.claims) ? guardGiven(post.text, input.claims) : null;
  if (given && given.length) {
    send({ type: "step", message: "Using the claims found in the preview" });
    found = { claims: given, extractor: (input as { extractor?: string }).extractor === "rules" ? "rules" : "rules + Gemini (from the preview)" };
  } else {
    send({ type: "step", message: "Finding the claims in the post" });
    found = await findClaims(post.text, send);
  }
  const { claims, extractor } = found;
  send({ type: "claims", claims, extractor });
  if (claims.length === 0) {
    send({ type: "error", message: "No checkable claims found. This works on posts that state numbers or facts: holders, top 10 share, mint or freeze revoked, liquidity, market cap, volume, price moves." });
    return null;
  }

  if (!post.token) {
    send({ type: "step", message: "Looking up which token the post is about" });
    const candidates = await suggestTokens(post.text).catch(() => []);
    send({
      type: "need_token",
      reason: mintsInText(post.text).length > 1 ? "The post names more than one token address. Pick the one it's about." : "The post has no token address. Tickers aren't unique on Solana, so pick the token or paste its address.",
      candidates,
    });
    return null;
  }

  if (post.postedAt) send({ type: "step", message: `Checking against CoinGecko data from ${post.postedAt.replace("T", " ").slice(0, 16)} UTC, when this was posted` });
  else send({ type: "step", message: "No post time given, so checking against today's data" });

  const ledger = new Ledger();
  await collectForClaims(ledger, post.token, new Set(claims.map((c) => c.kind)), post.postedAt, (m) => send({ type: "step", message: m }));

  send({ type: "step", message: "Judging each claim in code" });
  const results = judgeClaims(ledger, claims, post.postedAt, opts.now);
  const attrs = resolvePath(ledger.byRole("token")?.response, "data.attributes") as { name?: string; symbol?: string } | undefined;
  const bundle: CheckBundle = {
    version: 1,
    id: opts.id ?? newCheckId(),
    createdAt: new Date().toISOString(),
    post,
    tokenName: attrs?.name ?? null,
    tokenSymbol: attrs?.symbol ?? null,
    extractor,
    results,
    counts: countVerdicts(results),
    ledger: ledger.entries,
    payment: opts.payment ?? null,
  };
  try {
    await saveCheck(bundle);
  } catch (err) {
    console.error("save check failed", err);
    send({ type: "step", message: "Could not save this result for sharing; it is still shown below." });
  }
  send({ type: "done", bundle });
  return bundle;
}
