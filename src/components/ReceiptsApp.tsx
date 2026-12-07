"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import MemoView from "./MemoView";
import FlowSteps from "./FlowSteps";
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
// Where the payment is, shown in the status window and the confirmation card.
type PayStage = "none" | "opening" | "approve" | "sent" | "confirmed";
type Receipt = { signature: string; amount?: number; payer?: string; before?: number; after?: number };
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fetchBalance = () => fetch("/api/pay/balance").then((r) => r.json()).then((j) => (typeof j.usdc === "number" ? j.usdc : undefined)).catch(() => undefined);

export default function ReceiptsApp(props: { paymentMode: "devnet" | "off"; priceUsdc: number; initialSignature?: string; initialAddress?: string; aside?: React.ReactNode }) {
  const [address, setAddress] = useState(props.initialAddress ?? "");
  const [phase, setPhase] = useState<Phase>("idle");
  const [steps, setSteps] = useState<Step[]>([]);
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pay, setPay] = useState<{ url: string; reference: string; qr: string; address: string } | null>(null);
  const [walletNote, setWalletNote] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [stage, setStage] = useState<PayStage>("none");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const balanceBefore = useRef<number | undefined>(undefined);
  const walletBusy = useRef(false);
  const statusRef = useRef<HTMLElement>(null);
  const memoRef = useRef<HTMLDivElement>(null);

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
        if (e.type === "payment") {
          setSteps((s) => [...s, { message: e.ok ? `Payment confirmed for ${e.token}` : `Payment rejected: ${e.reason}`, kind: e.ok ? "ok" : "bad" }]);
          if (e.ok && e.signature) setReceipt((r) => ({ ...r, signature: e.signature, amount: e.amount ?? r?.amount, payer: e.payer ?? r?.payer }));
        }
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

  // Keep what is happening in view: the progress card once a run starts, the memo once it is done.
  const isStarted = phase !== "idle" || stage !== "none";
  useEffect(() => {
    if (isStarted && !props.initialSignature) statusRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isStarted, props.initialSignature]);
  useEffect(() => {
    if (phase === "done") setTimeout(() => memoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  }, [phase]);

  const start = async () => {
    if (stage !== "none" || phase === "paying" || phase === "running") return; // ignore double clicks
    setError(null);
    if (!BASE58.test(address.trim())) { setError("Paste a Solana token mint address (base58, 32 to 44 characters)."); return; }
    if (props.paymentMode === "off") return run({ address: address.trim() });
    // A phone browser has no wallet inside it, and wallets treat a solana: link as a plain send
    // (no memo, no reference). So reopen this page inside Phantom, where the wallet is injected.
    if (isPhone() && !injectedWallet()) { window.location.href = phantomBrowseUrl(address.trim()); return; }
    setStage("opening");
    setModalOpen(!!injectedWallet()); // with no wallet in the page, keep the QR code in view
    setReceipt(null);
    fetchBalance().then((b) => { balanceBefore.current = b; });

    const res = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: address.trim() }) });
    const j = await res.json();
    if (!res.ok) { setError(j.error ?? "Could not create a payment request."); setStage("none"); setModalOpen(false); return; }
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
        setStage("confirmed");
        setReceipt((r) => ({ ...r, signature: s.signature, before: balanceBefore.current }));
        // Show the Receipts wallet balance going up by the fee.
        // The RPC can lag a moment behind; retry before showing it, and never show a balance that did not move.
        (async () => {
          for (let i = 0; i < 4; i++) {
            const after = await fetchBalance();
            if (after !== undefined && balanceBefore.current !== undefined && after > balanceBefore.current) {
              setReceipt((r) => (r ? { ...r, after } : r));
              return;
            }
            await new Promise((r) => setTimeout(r, 1500));
          }
        })();
        setTimeout(() => setModalOpen(false), 1800);
        window.history.replaceState(null, "", `/r/${s.signature}`);
        run({ signature: s.signature });
      }
    }, 2500);
    // With a wallet in the page (extension, or Phantom's in-app browser), ask it to pay straight away.
    if (injectedWallet()) payWithWallet(request);
    else setStage("approve");
  };

  // Browser wallet: the server builds the transfer (with memo and reference), the wallet signs and sends it.
  // The polling above then finds it by reference, exactly as for a QR payment.
  const payWithWallet = async (p: { reference: string; address: string } | null = pay) => {
    if (!p || walletBusy.current) return; // one wallet pop-up at a time
    const wallet = injectedWallet();
    if (!wallet) { setWalletNote("No browser wallet found. Install Phantom, or scan the QR code with a phone wallet."); return; }
    walletBusy.current = true;
    setStage("approve");
    setModalOpen(true);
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
      setStage((st) => (st === "confirmed" ? st : "sent"));
      setReceipt((r) => r ?? { signature });
    } catch (err) {
      walletBusy.current = false;
      setStage("approve");
      const msg = err instanceof Error ? err.message : String(err);
      setWalletNote(/blockhash/i.test(msg)
        ? "Your wallet seems to be on mainnet. Turn on Testnet Mode (Solana Devnet) in Phantom's Developer Settings, then try again."
        : /reject|cancel|denied/i.test(msg) ? "You closed the wallet without paying. Press the button to try again." : `Wallet payment did not go through: ${msg}`);
    }
  };

  // Only rendered after a click, so reading window here is safe.
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const blinkUrl = origin && address ? `https://dial.to/?action=solana-action:${encodeURIComponent(`${origin}/api/actions/receipts?token=${address.trim()}`)}&cluster=devnet` : "";
  // On a phone, Phantom's in-app browser injects the wallet, so the button above works there.
  const phantomUrl = origin && address ? phantomBrowseUrl(address.trim()) : "";
  const phone = origin ? isPhone() : false;
  const busy = phase === "running" || phase === "paying" || stage === "opening";

  // Where we are in the five-stage flow.
  let current = 0;
  if (stage !== "none" || phase === "paying") current = 1;
  if (stage === "confirmed" || phase === "running" || props.initialSignature) current = 2;
  if (steps.some((x) => /Verifying|Draft/.test(x.message))) current = 3;
  const finished = phase === "done";
  const free = props.paymentMode === "off";
  const started = phase !== "idle" || stage !== "none" || !!props.initialSignature;
  const progress = finished ? 100 : Math.min(95, Math.round((steps.length / 12) * 100));
  const tokenLabel = EXAMPLES.find((e) => e.address === (pay?.address ?? address.trim()))?.label;

  const inputPanel = (
    <section className="panel glow p-5 sm:p-6 space-y-5">
      <div className="space-y-2">
        <label htmlFor="addr" className="block text-sm font-medium text-fg">Solana token mint address</label>
        <input
          id="addr"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") start(); }}
          placeholder="Paste a mint, e.g. DezXAZ8z7Pnrn…"
          spellCheck={false}
          className="w-full h-13 rounded-xl border border-line bg-bg/70 px-4 font-mono text-sm text-fg placeholder:text-muted/70 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60"
          disabled={busy}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Try</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              disabled={busy}
              onClick={() => setAddress(ex.address)}
              className={`rounded-full border px-3 py-1 font-medium transition-colors ${address.trim() === ex.address ? "border-brand bg-brand/15 text-fg" : "border-line text-muted hover:text-fg hover:border-muted"}`}
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>
      <button
        onClick={start}
        disabled={busy}
        className="w-full h-13 rounded-xl bg-brand-strong hover:bg-brand text-white font-semibold text-base transition-colors disabled:opacity-60 disabled:cursor-wait flex items-center justify-center gap-2"
      >
        {stage === "opening" ? <><span className="spinner" /> Opening your wallet…</>
          : free ? "Run due diligence →" : `Pay ${props.priceUsdc} USDC & get the memo →`}
      </button>
      <p className="text-xs text-muted leading-relaxed">
        {free
          ? "Payments are switched off in this deployment, so runs are free."
          : <>You approve one {props.priceUsdc} USDC payment in your wallet (Solana devnet). The memo is ready about 10 seconds later. Need test USDC? <a className="underline hover:text-fg" href="https://faucet.circle.com" target="_blank" rel="noreferrer">faucet.circle.com</a></>}
      </p>
      <div className="pt-1"><FlowSteps current={0} done={false} free={free} /></div>
    </section>
  );

  return (
    <div className="space-y-6">
      {!started && (props.aside
        ? <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-10 lg:gap-14 items-center">{inputPanel}<div className="hidden md:block">{props.aside}</div></div>
        : inputPanel)}

      {started && (
        <section ref={statusRef} className="panel p-5 sm:p-6 space-y-5 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.2em] text-muted">{finished ? "Done" : phase === "error" ? "Stopped" : "In progress"}</p>
              <p className="font-semibold truncate">
                {tokenLabel ? `${tokenLabel} · ` : ""}<span className="font-mono text-sm text-muted">{(pay?.address ?? bundle?.address ?? address.trim()) || "Paid receipt"}</span>
              </p>
            </div>
            {!props.initialSignature && (finished || phase === "error") && (
              <button onClick={() => window.location.assign("/")} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-muted">Check another token</button>
            )}
          </div>
          <FlowSteps current={current} done={finished} free={free} />
        </section>
      )}

      {phase === "paying" && pay && (
        <section className="panel p-5 sm:p-6 grid md:grid-cols-[1fr_auto] gap-6 items-center">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Pay {props.priceUsdc} USDC to unlock the memo</h2>
              <p className="text-sm text-muted">The payment carries a note naming this token, so the server can check exactly what was paid for.</p>
            </div>
            <button
              onClick={() => payWithWallet()}
              disabled={stage === "sent" || stage === "confirmed" || walletBusy.current}
              className="h-12 px-5 rounded-xl bg-brand-strong hover:bg-brand text-white font-semibold disabled:opacity-60 inline-flex items-center gap-2"
            >
              {stage === "approve" && walletBusy.current ? <><span className="spinner" /> Waiting for your wallet…</> : stage === "sent" ? <><span className="spinner" /> Confirming on Solana…</> : "Pay with browser wallet"}
            </button>
            {walletNote && <p className="text-sm text-fg/90" aria-live="polite">{walletNote}</p>}
            <div className="text-sm text-muted space-y-1.5">
              {phantomUrl && <p>On a phone? <a className="underline hover:text-fg" href={phantomUrl}>Open this page in the Phantom app</a>, then press Pay.</p>}
              {blinkUrl && <p>Or <a className="underline hover:text-fg" href={blinkUrl} target="_blank" rel="noreferrer">pay with the Blink on dial.to</a>.</p>}
              {!phone && <p>Or scan the Solana Pay QR with a wallet set to devnet (<a className="underline hover:text-fg" href={pay.url}>link</a>).</p>}
              <p className="flex items-center gap-2"><span className="pulse-dot text-brand">●</span> Waiting for the payment to land on Solana devnet</p>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pay.qr} alt="Solana Pay QR code for this payment" width={180} height={180} className="rounded-xl bg-white p-2 justify-self-center" />
        </section>
      )}

      {receipt && (stage === "confirmed" || phase === "running" || phase === "done") && (
        <section className="panel border-ok/40 p-5 flex gap-4 items-start" aria-live="polite">
          <span className="grid place-items-center size-9 shrink-0 rounded-full bg-ok/15 text-ok text-lg">✓</span>
          <div className="text-sm space-y-1 min-w-0">
            <p className="font-semibold text-ok text-base">Payment received{receipt.amount ? `: ${receipt.amount} USDC` : ""}</p>
            {receipt.payer && <p className="text-muted">From your wallet <span className="font-mono">{short(receipt.payer)}</span> to the Receipts wallet, checked on-chain.</p>}
            {receipt.before !== undefined && receipt.after !== undefined && (
              <p>Receipts wallet balance <span className="font-mono text-muted">{receipt.before} USDC</span> → <span className="font-mono font-semibold text-ok">{receipt.after} USDC</span></p>
            )}
            <a className="inline-block underline text-muted hover:text-fg" target="_blank" rel="noreferrer" href={`https://explorer.solana.com/tx/${receipt.signature}?cluster=devnet`}>
              View transaction {short(receipt.signature)} on Solana Explorer ↗
            </a>
          </div>
        </section>
      )}

      {modalOpen && stage !== "none" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Payment status">
          <div className="panel glow max-w-sm w-full p-6 space-y-5">
            <h2 className="font-semibold text-lg">{stage === "confirmed" ? "Payment confirmed" : stage === "sent" ? "Payment sent" : "Approve in your wallet"}</h2>
            <ol className="space-y-3 text-sm">
              {([
                [`Approve the ${props.priceUsdc} USDC payment in your wallet`, stage === "opening" || stage === "approve"],
                ["Confirming on Solana devnet", stage === "sent"],
                ["Payment received. Starting your memo", stage === "confirmed"],
              ] as const).map(([label, active], i) => {
                const order = { none: -1, opening: 0, approve: 0, sent: 1, confirmed: 2 }[stage];
                const done = i < order || (i === 2 && stage === "confirmed");
                return (
                  <li key={i} className={`flex items-center gap-3 ${done ? "text-ok" : active ? "text-fg" : "text-muted"}`}>
                    <span className="grid place-items-center size-6 shrink-0 rounded-full border border-current text-xs">
                      {done ? "✓" : active ? <span className="spinner" /> : i + 1}
                    </span>
                    {label}
                  </li>
                );
              })}
            </ol>
            {walletNote && stage !== "confirmed" && <p className="text-xs text-muted">{walletNote}</p>}
            <button onClick={() => setModalOpen(false)} className="text-xs underline text-muted hover:text-fg">Hide this window</button>
          </div>
        </div>
      )}

      {(phase === "running" || (steps.length > 0 && phase !== "done")) && (
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-line">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              {phase === "running" && <span className="spinner text-brand" />} The agent is working
            </h2>
            <span className="font-mono text-xs text-muted">{progress}%</span>
          </div>
          <div className="h-0.5 bg-line"><div className="h-full bar-live transition-all duration-500" style={{ width: `${progress}%` }} /></div>
          <ol className="px-5 py-4 space-y-1.5 font-mono text-[13px]">
            {steps.map((x, i) => (
              <li key={i} className={x.kind === "ok" ? "text-ok" : x.kind === "bad" ? "text-bad" : "text-fg/85"}>
                <span className="text-muted mr-2">{String(i + 1).padStart(2, "0")}</span>
                {x.kind === "ok" ? "✓" : x.kind === "bad" ? "✗" : "›"} {x.message}
              </li>
            ))}
            {phase === "running" && <li className="pulse-dot text-muted">  › working…</li>}
          </ol>
        </section>
      )}

      {error && (
        <p className="panel border-bad/50 text-bad p-4 text-sm" role="alert">{error}</p>
      )}

      {bundle && (
        <>
          <details className="panel px-5 py-3 text-sm">
            <summary className="cursor-pointer text-muted hover:text-fg">What the agent did ({steps.length} steps)</summary>
            <ol className="mt-3 font-mono text-xs space-y-1 text-fg/80">{steps.map((x, i) => <li key={i}>{x.message}</li>)}</ol>
          </details>
          <div ref={memoRef} className="scroll-mt-20"><MemoView bundle={bundle} /></div>
        </>
      )}
    </div>
  );
}
