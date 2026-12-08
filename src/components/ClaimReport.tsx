// The result of "Check a claim": one row per claim with its verdict, the reason
// in plain words, and the exact CoinGecko response and field it came from.
// Server-safe (no hooks), so the shareable /c/[id] page renders it directly.

import type { ApiEntry, LedgerEntry } from "@/lib/ledger";
import type { CheckBundle, ClaimResult, Verdict } from "@/lib/claims/types";
import { ReplyOnX } from "./ReplyOnX";

const LABEL: Record<Verdict, string> = { true: "True", false: "False", cant_check: "Can't check" };
const TAG: Record<Verdict, string> = { true: "tag tag-ok", false: "tag tag-bad", cant_check: "tag tag-mute" };
const KIND: Record<string, string> = {
  holders: "Holder count", top10_pct: "Top 10 holders' share", mint_renounced: "Mint authority", freeze_revoked: "Freeze authority",
  authorities_renounced: "Renounced", liquidity_usd: "Liquidity", lp_locked_pct: "Liquidity locked or burned", market_cap_usd: "Market cap",
  fdv_usd: "Fully diluted value", price_usd: "Price", price_change_pct: "Price move", volume_24h_usd: "24h volume",
  dev_holding_pct: "Developer's holding", on_coingecko: "Listed on CoinGecko", unsupported: "No data source",
};
const BASIS: Record<ClaimResult["basis"], string> = { at_post_time: "Data from the time of the post", live: "Today's data", none: "" };

const utc = (iso: string) => iso.replace("T", " ").slice(0, 16) + " UTC";

function SourceList({ r, ledger }: { r: ClaimResult; ledger: LedgerEntry[] }) {
  if (!r.sources.length) return null;
  const shown = r.sources.slice(0, 6);
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-muted hover:text-fg">Sources ({r.sources.length})</summary>
      <ul className="mt-2 space-y-1.5 font-mono text-[12.5px] leading-relaxed break-all">
        {shown.map((s, i) => {
          const e = ledger.find((x) => x.id === s.ref) as ApiEntry | undefined;
          return (
            <li key={i} className="rounded-lg bg-surface px-3 py-2">
              <span className="text-brand font-semibold">{s.ref}</span>{" "}
              {e ? <>GET {e.path}{e.params && Object.keys(e.params).some((k) => !["network", "address", "token_address", "timeframe"].includes(k)) ? `?${Object.entries(e.params).filter(([k]) => !["network", "address", "token_address", "timeframe"].includes(k)).map(([k, v]) => `${k}=${v}`).join("&")}` : ""} at {utc(e.timestamp)}</> : null}
              <br />→ {s.path} = {JSON.stringify(s.value)}
            </li>
          );
        })}
        {r.sources.length > shown.length && <li className="text-muted font-sans">and {r.sources.length - shown.length} more in the proof file</li>}
      </ul>
    </details>
  );
}

export default function ClaimReport({ bundle, shareUrl }: { bundle: CheckBundle; shareUrl?: string }) {
  const { counts, post } = bundle;
  const token = bundle.tokenSymbol ? `${bundle.tokenName} (${bundle.tokenSymbol})` : post.token;
  return (
    <div className="space-y-6">
      <div className="card-soft p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tag tag-ok">{counts.true} true</span>
          <span className="tag tag-bad">{counts.false} false</span>
          <span className="tag tag-mute">{counts.cant_check} can&apos;t check</span>
        </div>
        <blockquote className="whitespace-pre-wrap text-[17px] leading-relaxed border-l-4 border-line-2 pl-4 max-h-64 overflow-auto">{post.text}</blockquote>
        <dl className="grid sm:grid-cols-3 gap-4 text-sm">
          <div><dt className="text-muted">Token</dt><dd className="font-medium break-all">{token}</dd></div>
          <div>
            <dt className="text-muted">Posted</dt>
            <dd className="font-medium">
              {post.postedAt ? utc(post.postedAt) : "Not given, so today's data was used"}
              {post.postedAtSource === "post_id" && <span className="block text-muted font-normal">read from the post link</span>}
            </dd>
          </div>
          <div><dt className="text-muted">Checked</dt><dd className="font-medium">{utc(bundle.createdAt)}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-3">
          {shareUrl && <ReplyOnX bundle={bundle} shareUrl={shareUrl} />}
          {post.url && <a className="btn-ghost" href={post.url} target="_blank" rel="noreferrer">Open the post</a>}
          {bundle.payment && (
            <a className="btn-ghost" href={`https://explorer.solana.com/tx/${bundle.payment.signature}?cluster=${bundle.payment.cluster}`} target="_blank" rel="noreferrer">
              See the payment on Solana
            </a>
          )}
        </div>
      </div>

      <ol className="space-y-3">
        {bundle.results.map((r) => (
          <li key={r.claim.id} className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className={TAG[r.verdict]}>{LABEL[r.verdict]}</span>
              <span className="text-sm text-muted">{KIND[r.claim.kind] ?? r.claim.kind}</span>
              {BASIS[r.basis] && <span className="text-sm text-muted">· {BASIS[r.basis]}</span>}
            </div>
            <p className="mt-3 text-lg font-semibold">&ldquo;{r.claim.quote}&rdquo;</p>
            <p className="mt-1.5 text-[15px] text-muted leading-relaxed">{r.reason}</p>
            <SourceList r={r} ledger={bundle.ledger} />
          </li>
        ))}
      </ol>

      <p className="text-sm text-muted">
        Claims were found by {bundle.extractor === "rules" ? "built-in rules" : bundle.extractor}. Every verdict is decided by code, not by a model.
        A claim is True when it is within normal rounding (up to 15%, or 2 points for shares). Figures CoinGecko keeps no history for are only judged on posts under two hours old.
        {" "}Data by <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>.
      </p>
    </div>
  );
}
