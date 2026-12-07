"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import MemoView from "./MemoView";
import type { ReceiptBundle } from "@/lib/run";

const EXAMPLES = [
  { label: "BONK", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "WIF", address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { label: "POPCAT", address: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" },
];
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

type Step = { message: string; kind: "step" | "ok" | "bad" };
// Injected wallet (Phantom, Solflare, Backpack all expose this shape).
type InjectedWallet = {
  connect: () => Promise<{ publicKey: { toBase58: () => string } }>;
  signAndSendTransaction: (tx: unknown) => Promise<{ signature: string }>;
};
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const phantomBrowseUrl = (token: string) =>
  `https://phantom.app/ul/browse/${encodeURIComponent(`${window.location.origin}/?token=${token}`)}?ref=${encodeURIComponent(window.location.origin)}`;
function injectedWallet(): InjectedWallet | null {
  const w = window as unknown as { phantom?: { solana?: InjectedWallet }; solana?: InjectedWallet };
  return w.phantom?.solana ?? w.solana ?? null;
}
type Phase = "idle" | "paying" | "running" | "done" | "error";

export default function ReceiptsApp(props: { paymentMode: "devnet" | "off"; priceUsdc: number; initialSignature?: string; initialAddress?: string }) {
  const [address, setAddress] = useState(props.initialAddress ?? "");
  const [phase, setPhase] = useState<Phase>("idle");
  const [steps, setSteps] = useState<Step[]>([]);
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pay, setPay] = useState<{ url: string; reference: string; qr: string; address: string } | null>(null);
  const [walletNote, setWalletNote] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const run = useCallback(async (body: { address?: string; signature?: string }) => {
    setPhase("running");
    setSteps([]);
    setBundle(null);
    setError(null);
    const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.body) { setError("No response from server."); setPhase("error"); return; }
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
        if (e.type === "step") setSteps((s) => [...s, { message: e.message, kind: "step" }]);
        if (e.type === "payment") setSteps((s) => [...s, { message: e.ok ? `Payment confirmed for ${e.token}` : `Payment rejected: ${e.reason}`, kind: e.ok ? "ok" : "bad" }]);
        if (e.type === "attempt") setSteps((s) => [...s, e.passed
          ? { message: `Draft ${e.attempt}: verifier passed every check`, kind: "ok" }
          : { message: `Draft ${e.attempt}: verifier rejected ${e.failures.length} check(s)`, kind: "bad" }]);
        if (e.type === "done") { setBundle(e.bundle); setPhase("done"); }
        if (e.type === "error") { setError(e.message); setPhase("error"); }
      }
    }
  }, []);

  // Paid links (/r/<signature>) start straight away.
  useEffect(() => {
    if (!props.initialSignature) return;
    const t = setTimeout(() => run({ signature: props.initialSignature }), 0);
    return () => clearTimeout(t);
  }, [props.initialSignature, run]);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const start = async () => {
    setError(null);
    if (!BASE58.test(address.trim())) { setError("Paste a Solana token mint address (base58, 32 to 44 characters)."); return; }
    if (props.paymentMode === "off") return run({ address: address.trim() });
    // A phone browser has no wallet inside it, and wallets treat a solana: link as a plain send
    // (no memo, no reference). So reopen this page inside Phantom, where the wallet is injected.
    if (isPhone() && !injectedWallet()) { window.location.href = phantomBrowseUrl(address.trim()); return; }

    const res = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: address.trim() }) });
    const j = await res.json();
    if (!res.ok) { setError(j.error ?? "Could not create a payment request."); return; }
    const qr = await QRCode.toDataURL(j.url, { margin: 1, width: 220 });
    const request = { url: j.url, reference: j.reference, qr, address: address.trim() };
    setPay(request);
    setWalletNote(null);
    setPhase("paying");
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const s = await fetch(`/api/pay?reference=${j.reference}`).then((r) => r.json()).catch(() => null);
      if (s?.signature) {
        clearInterval(pollRef.current!);
        window.history.replaceState(null, "", `/r/${s.signature}`);
        run({ signature: s.signature });
      }
    }, 2500);
    // With a wallet in the page (extension, or Phantom's in-app browser), ask it to pay straight away.
    if (injectedWallet()) payWithWallet(request);
  };

  // Browser wallet: the server builds the transfer (with memo and reference), the wallet signs and sends it.
  // The polling above then finds it by reference, exactly as for a QR payment.
  const payWithWallet = async (p: { reference: string; address: string } | null = pay) => {
    if (!p) return;
    const wallet = injectedWallet();
    if (!wallet) { setWalletNote("No browser wallet found. Install Phantom, or scan the QR code with a phone wallet."); return; }
    try {
      setWalletNote("Approve the payment in your wallet (it must be set to devnet)…");
      const { publicKey } = await wallet.connect();
      const res = await fetch("/api/pay/tx", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: p.address, account: publicKey.toBase58(), reference: p.reference }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Could not build the payment.");
      const { Transaction } = await import("@solana/web3.js");
      const tx = Transaction.from(Uint8Array.from(atob(j.transaction), (c) => c.charCodeAt(0)));
      const { signature } = await wallet.signAndSendTransaction(tx);
      setWalletNote(`Sent (${signature.slice(0, 8)}…). Waiting for confirmation…`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setWalletNote(/blockhash/i.test(msg)
        ? "Your wallet seems to be on mainnet. Turn on Testnet Mode (Solana Devnet) in Phantom's Developer Settings, then try again."
        : `Wallet payment did not go through: ${msg}`);
    }
  };

  // Only rendered after a click, so reading window here is safe.
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const blinkUrl = origin && address ? `https://dial.to/?action=solana-action:${encodeURIComponent(`${origin}/api/actions/receipts?token=${address.trim()}`)}&cluster=devnet` : "";
  // On a phone, Phantom's in-app browser injects the wallet, so the button above works there.
  const phantomUrl = origin && address ? phantomBrowseUrl(address.trim()) : "";
  const phone = origin ? isPhone() : false;
  const busy = phase === "running" || phase === "paying";

  return (
    <div className="space-y-8">
      {!props.initialSignature && (
        <section className="bg-white border border-rule p-5 space-y-3">
          <label htmlFor="addr" className="block text-sm font-semibold">Solana token mint address</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
              className="flex-1 border border-rule px-3 py-2 font-mono text-sm bg-paper/40 focus:outline-2 focus:outline-ink"
              disabled={busy}
            />
            <button onClick={start} disabled={busy} className="bg-ink text-paper px-5 py-2 font-semibold disabled:opacity-50">
              {props.paymentMode === "off" ? "Run due diligence" : `Pay ${props.priceUsdc} USDC & run`}
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-xs items-center">
            <span className="text-muted">Try:</span>
            {EXAMPLES.map((ex) => (
              <button key={ex.label} disabled={busy} onClick={() => setAddress(ex.address)} className="border border-rule px-2 py-0.5 hover:bg-paper">
                {ex.label}
              </button>
            ))}
            {props.paymentMode === "off" && <span className="ml-auto text-muted">Payments are off in this deployment (local judging mode).</span>}
          </div>
        </section>
      )}

      {phase === "paying" && pay && (
        <section className="bg-white border border-rule p-5 grid sm:grid-cols-[220px_1fr] gap-5 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pay.qr} alt="Solana Pay QR code" width={220} height={220} />
          <div className="space-y-2 text-sm">
            <button onClick={() => payWithWallet()} className="bg-ink text-paper px-4 py-2 font-semibold">Pay with browser wallet</button>
            {walletNote && <p className="text-xs">{walletNote}</p>}
            <p className="font-semibold">Or scan the Solana Pay QR with a wallet set to devnet.</p>
            {!phone && <p><a className="underline" href={pay.url}>Open the Solana Pay link</a></p>}
            {phantomUrl && <p>On a phone? <a className="underline" href={phantomUrl}>Open this page in the Phantom app</a>, then tap the button above.</p>}
            {blinkUrl && <p><a className="underline" href={blinkUrl} target="_blank" rel="noreferrer">Pay with the Blink</a> on dial.to</p>}
            <p className="text-muted">
              Fee: {props.priceUsdc} devnet USDC. The memo starts automatically once the payment confirms.{" "}
              <span className="pulse-dot inline-block">●</span> waiting for payment
            </p>
            <p className="text-muted text-xs">Need devnet USDC? <a className="underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">faucet.circle.com</a> (choose Solana devnet).</p>
          </div>
        </section>
      )}

      {(phase === "running" || steps.length > 0) && phase !== "done" && (
        <section className="bg-white border border-rule p-5">
          <h2 className="text-xs uppercase tracking-widest text-muted mb-2">Agent activity</h2>
          <ol className="space-y-1 font-mono text-sm">
            {steps.map((s, i) => (
              <li key={i} className={s.kind === "ok" ? "text-ok" : s.kind === "bad" ? "text-bad" : ""}>
                {s.kind === "ok" ? "✓" : s.kind === "bad" ? "✗" : "›"} {s.message}
              </li>
            ))}
            {phase === "running" && <li className="pulse-dot">› working…</li>}
          </ol>
        </section>
      )}

      {error && <p className="border border-bad text-bad bg-white p-4 text-sm">{error}</p>}

      {bundle && (
        <>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Agent activity ({steps.length} steps)</summary>
            <ol className="mt-2 font-mono space-y-1">{steps.map((s, i) => <li key={i}>{s.message}</li>)}</ol>
          </details>
          <MemoView bundle={bundle} />
        </>
      )}
    </div>
  );
}
