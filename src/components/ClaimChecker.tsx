"use client";

// "Check a claim": paste a post (and its X link), see the claims we found,
// pay a small USDC fee on devnet (or free when payments are off), then get a verdict per claim.

import { useState } from "react";
import QRCode from "qrcode";
import ClaimReport from "./ClaimReport";
import type { CheckBundle, ExtractedClaim } from "@/lib/claims/types";
import type { TokenCandidate } from "@/lib/claims/run";

// Written for this demo so the page can be tried in one click. They are NOT real posts.
const SAMPLES = [
  {
    label: "Sample: BONK",
    text: "$BONK is the Solana dog 🐕 1M+ holders, top 10 hold only 15%, mint revoked, freeze revoked. $5M liquidity, $2B mcap. Up 50% this week 🚀\nCA: DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    label: "Sample: WIF",
    text: "$WIF 🧢 over 200k holders, dev holds 0%, contract renounced, LP burned 🔥 24h volume $50M. Doxxed team, Binance listing soon. 100x incoming\nCA: EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  },
];

const KIND: Record<string, string> = {
  holders: "Holder count", top10_pct: "Top 10 share", mint_renounced: "Mint authority", freeze_revoked: "Freeze authority",
  authorities_renounced: "Renounced", liquidity_usd: "Liquidity", lp_locked_pct: "LP locked / burned", market_cap_usd: "Market cap",
  fdv_usd: "FDV", price_usd: "Price", price_change_pct: "Price move", volume_24h_usd: "24h volume", dev_holding_pct: "Dev holding",
  on_coingecko: "On CoinGecko", unsupported: "No data source",
};

type Preview = {
  post: { postedAt: string | null; postedAtSource: string | null; token: string | null };
  claims: ExtractedClaim[];
  extractor: string;
  candidates: TokenCandidate[];
  hash: string;
  payment: { amount: number; cluster: string } | null;
};

type InjectedWallet = {
  connect: () => Promise<{ publicKey: { toBase58: () => string } }>;
  signAndSendTransaction: (tx: unknown) => Promise<{ signature: string }>;
};
function injectedWallet(): InjectedWallet | null {
  const w = window as unknown as { phantom?: { solana?: InjectedWallet }; solana?: InjectedWallet };
  return w.phantom?.solana ?? w.solana ?? null;
}
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const utc = (iso: string) => iso.replace("T", " ").slice(0, 16) + " UTC";

/** A thrown error in plain words: network failures get a next step instead of "Failed to fetch". */
function plainError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/failed to fetch|network|load failed|aborted/i.test(msg)) return "We couldn't reach the server. Check your connection and try again.";
  return msg;
}

export default function ClaimChecker() {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [when, setWhen] = useState(""); // datetime-local, read as UTC
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const [payNote, setPayNote] = useState("");
  const [bundle, setBundle] = useState<CheckBundle | null>(null);

  const input = () => ({ text, url: url.trim() || null, postedAt: !url.trim() && when ? new Date(`${when}:00Z`).toISOString() : null, token: token.trim() || null });

  const reset = () => {
    setPreview(null);
    setBundle(null);
    setSteps([]);
    setError("");
    setQr("");
    setPayNote("");
  };

  const findClaims = async () => {
    reset();
    setBusy(true);
    try {
      const res = await fetch("/api/check/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input()) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Something went wrong.");
      setPreview(j);
      if (!j.post.token && j.candidates.length === 1) setToken(j.candidates[0].address);
    } catch (err) {
      setError(plainError(err));
    } finally {
      setBusy(false);
    }
  };

  const run = async (signature?: string) => {
    setBusy(true);
    setSteps([]);
    setError("");
    try {
      const res = await fetch("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...input(), signature, claims: preview?.claims, extractor: preview?.extractor }) });
      if (!res.body) throw new Error("No response from the server.");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line);
          if (e.type === "step") setSteps((s) => [...s, e.message]);
          if (e.type === "payment" && e.ok) setSteps((s) => [...s, `Payment confirmed: ${e.amount} USDC`]);
          if (e.type === "error") setError(e.message);
          if (e.type === "need_token") setError(e.reason);
          if (e.type === "done") setBundle(e.bundle);
        }
      }
    } catch (err) {
      setError(plainError(err));
    } finally {
      setBusy(false);
    }
  };

  // Poll for a payment made by QR code (Solana Pay), then run.
  const waitFor = async (reference: string) => {
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const s = await fetch(`/api/pay?reference=${reference}`).then((r) => r.json()).catch(() => null);
      if (s?.signature) {
        setQr("");
        setPayNote("Payment found on Solana. Checking the claims…");
        return run(s.signature);
      }
    }
    setPayNote("No payment seen after three minutes. Try again.");
  };

  const payWithWallet = async () => {
    const wallet = injectedWallet();
    if (!wallet) {
      // No browser wallet: show a Solana Pay QR code for a phone wallet instead.
      const res = await fetch("/api/check/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      const j = await res.json();
      if (!res.ok) return setError(j.error ?? "We couldn't create the payment.");
      setQr(await QRCode.toDataURL(j.url, { margin: 1, width: 240 }));
      setPayNote("Scan with a Solana wallet set to devnet. We'll start as soon as the payment lands.");
      return waitFor(j.reference);
    }
    try {
      setPayNote("Approve the payment in your wallet…");
      const { publicKey } = await wallet.connect();
      const res = await fetch("/api/check/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, account: publicKey.toBase58() }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "We couldn't build the payment.");
      const { Transaction } = await import("@solana/web3.js");
      const tx = Transaction.from(Uint8Array.from(atob(j.transaction), (c) => c.charCodeAt(0)));
      const { signature } = await wallet.signAndSendTransaction(tx);
      setPayNote(`Sent (${signature.slice(0, 8)}…). Waiting for Solana to confirm it…`);
      // The transaction needs to be confirmed before the server can read it.
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const s = await fetch(`/api/pay?reference=${j.reference}`).then((r) => r.json()).catch(() => null);
        if (s?.signature) break;
      }
      setPayNote("Payment confirmed.");
      return run(signature);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPayNote(/blockhash/i.test(msg) ? "Your wallet is on mainnet. Switch it to devnet (Phantom: Settings → Developer Settings → Testnet Mode) and try again."
        : /reject|cancel|denied/i.test(msg) ? "You closed the wallet without paying." : "Your wallet didn't send the payment. Make sure it's on Solana devnet and has test USDC.");
    }
  };

  const claimsFound = preview?.claims.length ?? 0;
  const tokenReady = !!preview?.post.token || BASE58.test(token.trim());
  const shareUrl = bundle && typeof window !== "undefined" ? `${window.location.origin}/c/${bundle.id}` : "";

  return (
    <div className="space-y-8">
      <div className="card p-5 sm:p-7 space-y-4">
        <label className="block">
          <span className="text-sm font-semibold">The post</span>
          <textarea
            className="mt-2 w-full min-h-40 rounded-xl bg-surface p-4 text-[16px] leading-relaxed outline-none focus:ring-2 focus:ring-brand"
            placeholder="Paste a post about a Solana token, e.g. “10k holders, top 10 hold only 12%, mint revoked, $2M liquidity…”"
            value={text}
            onChange={(e) => { setText(e.target.value); reset(); }}
            maxLength={4000}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button key={s.label} type="button" className="chip" onClick={() => { setText(s.text); setUrl(""); setWhen(""); setToken(""); reset(); }}>
              {s.label}
            </button>
          ))}
          <span className="text-sm text-muted self-center">Samples are written for this demo, not real posts.</span>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-sm font-semibold">Link to the post on X <span className="font-normal text-muted">(optional)</span></span>
            <input className="mt-2 w-full h-12 rounded-xl bg-surface px-4 outline-none focus:ring-2 focus:ring-brand" placeholder="https://x.com/name/status/…" value={url} onChange={(e) => { setUrl(e.target.value); reset(); }} />
            <span className="mt-1 block text-sm text-muted">The link tells us exactly when it was posted, so we check the data from that moment.</span>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Or when it was posted, in UTC <span className="font-normal text-muted">(optional)</span></span>
            <input type="datetime-local" className="mt-2 w-full h-12 rounded-xl bg-surface px-4 outline-none focus:ring-2 focus:ring-brand disabled:opacity-50" value={when} disabled={!!url.trim()} onChange={(e) => { setWhen(e.target.value); reset(); }} />
            <span className="mt-1 block text-sm text-muted">Leave both empty to check against today&apos;s data.</span>
          </label>
        </div>
        <button className="btn" onClick={findClaims} disabled={busy || !text.trim()}>
          {busy && !preview ? <><span className="spinner" /> Reading the post…</> : "Find the claims"}
        </button>
      </div>

      {preview && !bundle && (
        <div className="card p-5 sm:p-7 space-y-5">
          <div>
            <h2 className="text-xl font-semibold">{claimsFound ? `${claimsFound} claim${claimsFound === 1 ? "" : "s"} found` : "No checkable claims found"}</h2>
            <p className="text-sm text-muted mt-1">
              {preview.post.postedAt ? `Posted ${utc(preview.post.postedAt)}${preview.post.postedAtSource === "post_id" ? " (read from the link)" : ""}. ` : "No post time, so today's data will be used. "}
              Found by {preview.extractor === "rules" ? "built-in rules" : preview.extractor}.
            </p>
          </div>
          {claimsFound > 0 && (
            <ul className="flex flex-wrap gap-2">
              {preview.claims.map((c) => (
                <li key={c.id} className="tag tag-mute"><span className="text-fg">{KIND[c.kind]}:</span> “{c.quote}”</li>
              ))}
            </ul>
          )}

          {claimsFound > 0 && !preview.post.token && (
            <div className="space-y-3">
              <p className="font-semibold">Which token is this about?</p>
              <p className="text-sm text-muted">The post has no token address{preview.candidates.length ? ", and tickers aren't unique on Solana. Pick one or paste the address." : ". Paste the token's address."}</p>
              <div className="flex flex-wrap gap-2">
                {preview.candidates.map((c) => (
                  <button key={c.address} type="button" className="chip" aria-pressed={token === c.address} onClick={() => setToken(c.address)}>
                    {c.symbol} · {c.name} · {c.address.slice(0, 4)}…{c.address.slice(-4)}
                  </button>
                ))}
              </div>
              <input className="w-full h-12 rounded-xl bg-surface px-4 font-mono text-sm outline-none focus:ring-2 focus:ring-brand" placeholder="Token address (mint)" value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
          )}

          {claimsFound > 0 && (
            preview.payment ? (
              <div className="space-y-3">
                <button className="btn" disabled={busy || !tokenReady} onClick={payWithWallet}>
                  Pay {preview.payment.amount} USDC and check {claimsFound} claim{claimsFound === 1 ? "" : "s"}
                </button>
                <p className="text-sm text-muted">Paid in USDC on Solana devnet (test money). The payment&apos;s memo carries this post&apos;s fingerprint ({preview.hash}), so it pays for this post only.</p>
                {payNote && <p className="text-sm">{payNote}</p>}
                {qr && <img src={qr} alt="Solana Pay QR code for this check" width={240} height={240} className="rounded-xl" />}
              </div>
            ) : (
              <button className="btn" disabled={busy || !tokenReady} onClick={() => run()}>
                {busy ? <><span className="spinner" /> Checking…</> : `Check ${claimsFound} claim${claimsFound === 1 ? "" : "s"}`}
              </button>
            )
          )}

          {steps.length > 0 && (
            <ol className="space-y-1.5 text-sm text-muted">
              {steps.map((s, i) => <li key={i} className="flex gap-2"><span className="text-ok">✓</span>{s}</li>)}
            </ol>
          )}
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-bad-bg text-bad px-4 py-3">{error}</p>}

      {bundle && (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Saved at <a className="underline" href={`/c/${bundle.id}`}>{shareUrl}</a>
          </p>
          <ClaimReport bundle={bundle} shareUrl={shareUrl} />
        </div>
      )}
    </div>
  );
}
