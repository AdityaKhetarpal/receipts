"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import MemoView from "./MemoView";
import FlowSteps from "./FlowSteps";
import ReceiptRun from "./ReceiptRun";
import TokenLogo from "./TokenLogo";
import ChangesCard from "./ChangesCard";
import type { Changes } from "@/lib/changes";
import type { ReceiptBundle } from "@/lib/run";
import { EXAMPLES, HERO_EXAMPLES } from "@/lib/examples";
import { fromBase64, usePayer } from "./wallet/payer";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

type Step = { message: string; kind: "step" | "ok" | "bad" };
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const phantomBrowseUrl = (token: string) =>
  `https://phantom.app/ul/browse/${encodeURIComponent(`${window.location.origin}/?token=${token}`)}?ref=${encodeURIComponent(window.location.origin)}`;
type Phase = "idle" | "paying" | "running" | "done" | "error";
// Where the payment is, shown in the status window and the confirmation card.
type PayStage = "none" | "opening" | "approve" | "sent" | "confirmed";
type Receipt = { signature: string; amount?: number; payer?: string; before?: number; after?: number };
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fetchBalance = () => fetch("/api/pay/balance").then((r) => r.json()).then((j) => (typeof j.usdc === "number" ? j.usdc : undefined)).catch(() => undefined);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Server and wallet messages, rewritten as: what happened, and what to do. Raw text stays available as detail. */
export function friendlyError(raw: string, price: number): string {
  const r = raw.toLowerCase();
  if (/invalid param|failed to get transaction|wrongsize|invalid signature/.test(r)) return "We couldn't find this payment on Solana devnet. Check the link, or start a new check from the home page.";
  if (/not found or not confirmed/.test(r)) return "We can't see this payment on Solana yet. It can take up to a minute. Refresh this page to try again.";
  if (/failed on-chain/.test(r)) return "This payment failed on Solana, so no money moved. Try paying again.";
  if (/older than/.test(r)) return "This payment link has expired. Start a new check from the home page.";
  if (/no proof of post memo/.test(r)) return "This payment wasn't made through Proof of Post, so we can't tell which token it's for. Pay with the button on the home page.";
  const saw = raw.match(/saw ([\d.]+)/i);
  const want = raw.match(/expected ([\d.]+)/i);
  if (/expected .* usdc/.test(r) && saw) return `This payment was ${saw[1]} USDC, but this check costs ${want?.[1] ?? price} USDC.`;
  if (/different token/.test(r)) return "This payment was for a different token. Open the link from that payment, or pay again for this token.";
  if (/payment required/.test(r)) return "Pay first to get this memo.";
  if (/already being processed/.test(r)) return "Your memo is already being written. Refresh in a minute.";
  if (/not a valid solana token address/.test(r)) return "That doesn't look like a Solana token address. It should be 32 to 44 letters and numbers.";
  if (/429|rate limit|too many/.test(r)) return "CoinGecko is busy right now. Wait a minute and try again; you won't be charged twice.";
  return raw;
}

/** A writer's model id in plain words, for progress steps. */
function shortWriter(model: string): string {
  if (/template/i.test(model)) return "a fixed template";
  if (/gpt-oss|groq/i.test(model)) return "Groq";
  if (/gemini/i.test(model)) return "Gemini";
  if (/claude/i.test(model)) return "Claude";
  return model;
}

/** Server progress messages, in plain words. */
function plainStep(m: string): string {
  let x: RegExpMatchArray | null;
  if (/^Fetching token market data/.test(m)) return "Fetching price, market cap and security flags from CoinGecko";
  if ((x = m.match(/^Finding comparables in category "(.+)"/))) return `Finding similar tokens in the "${x[1]}" category`;
  if (/^No category on CoinGecko/.test(m)) return "No category on CoinGecko, so no similar tokens to compare";
  if (/^Category has no other Solana tokens/.test(m)) return "No other Solana tokens in that category to compare";
  if ((x = m.match(/^Fetching market data for (\d+) comparable/))) return `Fetching data for ${x[1]} similar tokens`;
  if ((x = m.match(/^Logged (\d+) CoinGecko responses/))) return `Saved ${x[1]} answers from CoinGecko`;
  if ((x = m.match(/^Computed (\d+) derived metrics/))) return `Calculated ${x[1]} figures in code`;
  if ((x = m.match(/^Writing the memo from the ledger \((.+)\)/))) return `Writing the memo with ${shortWriter(x[1])}`;
  if ((x = m.match(/^(.+?) failed \(.*\); using (.+) instead$/))) return `${shortWriter(x[1])} is busy, so ${shortWriter(x[2])} is writing the memo instead`;
  if ((x = m.match(/^Rewriting the memo to fix (\d+)/))) return `${plural(+x[1], "figure", "figures")} didn't match. Rewriting the memo`;
  if (/^Verifying every figure/.test(m)) return "Checking every figure against its source";
  return m;
}

type Kind = "memo" | "watch";

export default function ReceiptsApp(props: { paymentMode: "devnet" | "off"; priceUsdc: number; watchPriceUsdc?: number; watchDays?: number; initialSignature?: string; initialAddress?: string; initialKind?: Kind; center?: boolean }) {
  const payer = usePayer();
  // The pricing page's watch button links to /?plan=watch, so that option starts selected.
  const [kind, setKind] = useState<Kind>(props.initialKind ?? "memo");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const away = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [menuOpen]);
  const [changes, setChanges] = useState<Changes | null>(null);
  const [watch, setWatch] = useState<{ id: string; endsAt: string; days: number } | null>(null);
  const watchPrice = props.watchPriceUsdc;
  const watchDays = props.watchDays ?? 7;
  const price = kind === "watch" && watchPrice ? watchPrice : props.priceUsdc;
  const [address, setAddress] = useState(props.initialAddress ?? "");
  const [phase, setPhase] = useState<Phase>("idle");
  const [steps, setSteps] = useState<Step[]>([]);
  const [bundle, setBundle] = useState<ReceiptBundle | null>(null);
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [paidOk, setPaidOk] = useState(false);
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
  const fail = useCallback((raw: string) => {
    const text = friendlyError(raw, props.priceUsdc);
    setError({ text, detail: text === raw ? undefined : raw });
  }, [props.priceUsdc]);

  const run = useCallback(async (body: { address?: string; signature?: string }) => {
    setPhase("running");
    setSteps([]);
    setBundle(null);
    setError(null);
    const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res?.body) { fail("We couldn't reach the server. Check your connection and refresh."); setPhase("error"); return; }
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
        if (e.type === "step") setSteps((s) => [...s, { message: plainStep(e.message), kind: "step" }]);
        if (e.type === "payment") {
          if (e.ok) setPaidOk(true);
          setSteps((s) => [...s, e.ok
            ? { message: `Payment confirmed${e.token ? ` for ${short(e.token)}` : ""}`, kind: "ok" }
            : { message: `Payment not accepted: ${friendlyError(e.reason ?? "", props.priceUsdc)}`, kind: "bad" }]);
          if (e.ok && e.signature) setReceipt((r) => ({ ...r, signature: e.signature, amount: e.amount ?? r?.amount, payer: e.payer ?? r?.payer }));
        }
        if (e.type === "attempt") setSteps((s) => [...s, e.passed
          ? { message: "Every figure matches its source", kind: "ok" }
          : { message: `${plural(e.failures.length, "figure", "figures")} didn't match (draft ${e.attempt} of 3)`, kind: "bad" }]);
        if (e.type === "done") { setBundle(e.bundle); setPhase("done"); }
        if (e.type === "changes") setChanges(e.changes);
        if (e.type === "watch") setWatch({ id: e.id, endsAt: e.endsAt, days: e.days });
        if (e.type === "error") { fail(e.message); setPhase("error"); }
      }
    }
  }, [fail, props.priceUsdc]);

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
    setFieldError(null);
    if (!BASE58.test(address.trim())) { setFieldError("That doesn't look like a Solana token address. It should be 32 to 44 letters and numbers, like DezXAZ8z…B263."); return; }
    if (props.paymentMode === "off") return run({ address: address.trim() });
    // Without Privy, a phone browser has no wallet inside it, and wallets treat a solana: link as a plain
    // send (no memo, no reference). So reopen this page inside Phantom, where the wallet is injected.
    // With Privy, the visitor picks a mobile wallet or an email wallet right here instead.
    if (payer.kind === "injected" && isPhone() && !payer.available()) { window.location.href = phantomBrowseUrl(address.trim()); return; }
    setStage("opening");
    setModalOpen(payer.available()); // with no way to pay in the page, keep the QR code in view
    setReceipt(null);
    fetchBalance().then((b) => { balanceBefore.current = b; });

    const res = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: address.trim(), kind }) });
    const j = await res.json();
    if (!res.ok) { setFieldError(friendlyError(j.error ?? "We couldn't start the payment. Try again.", props.priceUsdc)); setStage("none"); setModalOpen(false); return; }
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
        // Show the Proof of Post wallet balance going up by the fee.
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
    // With a wallet in reach (Privy's picker, an extension, or Phantom's in-app browser), ask it to pay straight away.
    if (payer.available()) payWithWallet(request);
    else setStage("approve");
  };

  // Browser wallet: the server builds the transfer (with memo and reference), the wallet signs and sends it.
  // The polling above then finds it by reference, exactly as for a QR payment.
  const payWithWallet = async (p: { reference: string; address: string } | null = pay) => {
    if (!p || walletBusy.current) return; // one wallet pop-up at a time
    if (!payer.available()) { setWalletNote("No wallet found in this browser. Install a Solana wallet such as Phantom, Solflare or Backpack, or scan the QR code with a phone wallet."); return; }
    walletBusy.current = true;
    setStage("approve");
    setModalOpen(true);
    try {
      setWalletNote(payer.kind === "privy" ? "Pick your wallet, then approve the payment. It runs on Solana devnet." : "Approve the payment in your wallet. It must be set to Solana devnet.");
      const account = await payer.connect();
      const res = await fetch("/api/pay/tx", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: p.address, account, reference: p.reference, kind }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "We couldn't build the payment.");
      const signature = await payer.signAndSend(fromBase64(j.transaction));
      setWalletNote(`Sent (${signature.slice(0, 8)}…). Confirming on Solana…`);
      setStage((st) => (st === "confirmed" ? st : "sent"));
      setReceipt((r) => r ?? { signature });
    } catch (err) {
      walletBusy.current = false;
      setStage("approve");
      const msg = err instanceof Error ? err.message : String(err);
      setWalletNote(/blockhash/i.test(msg)
        ? "Your wallet is on mainnet. Switch it to Solana devnet (in Phantom: Settings → Developer Settings → Testnet Mode), then try again."
        : /wallet app/i.test(msg) ? msg
        : /reject|cancel|denied|closed/i.test(msg) ? "You closed the wallet without paying. Press Pay to try again."
        : "Your wallet didn't send the payment. Make sure it's set to Solana devnet and has test USDC, then try again.");
    }
  };

  // Only rendered after a click, so reading window here is safe.
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  // The Blink carries this payment's reference, so the page sees a Blink payment land just like a QR one.
  const blinkUrl = origin && address ? `https://dial.to/?action=solana-action:${encodeURIComponent(`${origin}/api/actions/receipts?token=${address.trim()}&kind=${kind}${pay ? `&reference=${pay.reference}` : ""}`)}&cluster=devnet` : "";
  // Without Privy, a phone can still pay inside Phantom's in-app browser, where the wallet is injected.
  const phantomUrl = payer.kind === "injected" && origin && address ? phantomBrowseUrl(address.trim()) : "";
  const phone = typeof navigator !== "undefined" && isPhone();

  const busy = phase === "running" || phase === "paying" || stage === "opening";
  const free = props.paymentMode === "off";

  // Where we are in the five-stage flow. The Pay step is only ticked once the payment is confirmed.
  const paid = free || paidOk || stage === "confirmed";
  let current = 0;
  if (stage !== "none" || phase === "paying" || props.initialSignature) current = 1;
  if (paid && (phase === "running" || phase === "done")) current = 2;
  if (steps.some((x) => /^Checking every figure|didn't match|matches its source/.test(x.message))) current = 3;
  const finished = phase === "done";
  const stopped = phase === "error";
  const started = phase !== "idle" || stage !== "none" || !!props.initialSignature;
  const tokenLabel = EXAMPLES.find((e) => e.address === (pay?.address ?? address.trim()))?.label;
  const subject = tokenLabel ?? (bundle?.address ? short(bundle.address) : address.trim() ? short(address.trim()) : "your token");

  const inputPanel = (
    <div>
      <form
        onSubmit={(e) => { e.preventDefault(); start(); }}
        className={`addr-bar w-full max-w-[600px] ${props.center ? "mx-auto" : ""} ${fieldError ? "is-error" : ""}`}
      >
        <label htmlFor="addr" className="sr-only">Token address</label>
        <input
          id="addr"
          value={address}
          onChange={(e) => { setAddress(e.target.value); setFieldError(null); }}
          placeholder="Paste a Solana token address"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!fieldError}
          aria-describedby={fieldError ? "addr-err" : undefined}
          className="addr-input"
          disabled={busy}
        />
        {/* One button, two plans: the main part pays for the chosen plan, the arrow opens the choice. */}
        <div ref={menuRef} className="addr-split">
          <button type="submit" disabled={busy} className={`addr-go ${!free && watchPrice ? "addr-go-main" : ""}`}>
            {stage === "opening" ? <><span className="spinner" /> Opening your wallet…</>
              : free ? "Get the memo (free)" : kind === "watch" ? `Memo + watch · ${price} USDC` : `Get the memo · ${price} USDC`}
          </button>
          {!free && watchPrice ? (
            <button type="button" disabled={busy} className="addr-go addr-go-more" aria-haspopup="menu" aria-expanded={menuOpen}
              aria-label="Choose a plan: one memo, or a memo with a daily watch" onClick={() => setMenuOpen((o) => !o)}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className={`transition-transform ${menuOpen ? "rotate-180" : ""}`}><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          ) : null}
          {menuOpen && !free && watchPrice ? (
            <div role="menu" aria-label="Choose a plan" className="addr-menu">
              {([
                ["memo", "One memo", props.priceUsdc, "A one-page memo with a source for every figure."],
                ["watch", `Memo + ${watchDays}-day watch`, watchPrice, `The memo, then a re-check every day for ${watchDays} days. Changes are flagged.`],
              ] as const).map(([k, title, usdc, line]) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={kind === k}
                  onClick={() => { setKind(k); setMenuOpen(false); }} className={`addr-opt ${kind === k ? "is-on" : ""}`}>
                  <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{title}</span><span className="font-semibold tabular-nums">{usdc} USDC</span></span>
                  <span className="block mt-0.5 text-[13px] text-[#6b5f57] leading-snug">{line}</span>
                </button>
              ))}
              <p className="px-3 pt-2 pb-1 text-[12px] text-[#6b5f57]">Paid in devnet test USDC. <a className="underline underline-offset-2" href="https://faucet.circle.com" target="_blank" rel="noreferrer">Get some free</a></p>
            </div>
          ) : null}
        </div>
      </form>
      {fieldError && <p id="addr-err" role="alert" className={`mt-2 text-sm font-medium ${props.center ? "rounded-xl bg-bad-bg text-bad px-3 py-2 text-center" : "text-bad"}`}>{fieldError}</p>}
      <div className={`mt-5 token-row max-w-[640px] items-center ${props.center ? "mx-auto" : "is-start"}`}>
        <span className="text-sm text-muted shrink-0 pr-1">Try</span>
        {HERO_EXAMPLES.map((ex) => (
          <button key={ex.label} type="button" disabled={busy} aria-pressed={address.trim() === ex.address} title={`${ex.name} (${ex.symbol})`}
            onClick={() => { setAddress(ex.address); setFieldError(null); }} className="chip shrink-0">
            <TokenLogo src={ex.logo} symbol={ex.label} size={22} />
            {ex.label}
          </button>
        ))}
        <span className="chip chip-soon shrink-0">Many more coming soon</span>
      </div>
      {free && <p className={`mt-3 text-sm text-muted ${props.center ? "text-center" : ""}`}>Payments are switched off on this copy of the site, so checks are free.</p>}
    </div>
  );

  return (
    <div className="space-y-5">
      {!started && inputPanel}

      {started && (
        <section ref={statusRef} className="card p-5 sm:p-6 space-y-5 scroll-mt-24" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${stopped ? "text-bad" : finished ? "text-ok" : "text-muted"}`}>
                {finished ? "Done" : stopped ? "Stopped" : `Step ${Math.min(current + 1, 5)} of 5`}
              </p>
              <p className="text-lg font-semibold truncate">
                {finished ? `Memo ready for ${subject}` : stopped ? `We couldn't finish the memo for ${subject}` : current >= 2 ? `Checking ${subject}…` : `Paying for ${subject}`}
              </p>
            </div>
            {(finished || stopped) && (
              <button onClick={() => window.location.assign("/")} className="btn-ghost">Check another token</button>
            )}
          </div>
          <FlowSteps current={current} done={finished} free={free} />
        </section>
      )}

      {phase === "paying" && pay && (
        <section className="card p-5 sm:p-6 grid md:grid-cols-[1fr_auto] gap-6 items-center">
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold">Pay {price} USDC to get your memo{kind === "watch" ? ` and a ${watchDays}-day watch` : ""}</h2>
              <p className="text-muted">The payment includes this token&apos;s address, so we can confirm exactly what you paid for.</p>
            </div>
            <button
              onClick={() => payWithWallet()}
              disabled={stage === "sent" || stage === "confirmed" || walletBusy.current}
              className="btn"
            >
              {stage === "approve" && walletBusy.current ? <><span className="spinner" /> Waiting for your wallet…</> : stage === "sent" ? <><span className="spinner" /> Confirming on Solana…</> : "Pay with my wallet"}
            </button>
            {walletNote && <p className="text-sm text-fg" aria-live="polite">{walletNote}</p>}
            <div className="text-sm text-muted space-y-2">
              {phantomUrl && <p>On a phone? <a className="underline underline-offset-2 text-fg py-1" href={phantomUrl}>Open this page in Phantom</a> and pay there.</p>}
              {blinkUrl && <p>Or pay with the <a className="underline underline-offset-2 text-fg py-1" href={blinkUrl} target="_blank" rel="noreferrer">Solana Blink</a>.</p>}
              {!phone && <p>Or scan the QR code with a wallet set to devnet (<a className="underline underline-offset-2 text-fg py-1" href={pay.url}>payment link</a>).</p>}
              <p className="flex items-center gap-2"><span className="pulse-dot text-acc-2" aria-hidden>●</span> Waiting for your payment on Solana devnet…</p>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pay.qr} alt="Solana Pay QR code for this payment" width={180} height={180} className="rounded-xl bg-white p-2 shadow-[0_0_0_1px_var(--line)] justify-self-center" />
        </section>
      )}

      {receipt && paid && (stage === "confirmed" || phase === "running" || phase === "done") && (
        <section className="card p-5 flex gap-4 items-start shadow-[inset_0_0_0_1.5px_var(--ok)]" aria-live="polite">
          <span className="tick !size-9" aria-hidden />
          <div className="text-sm space-y-1 min-w-0">
            <p className="font-semibold text-ok text-base">Payment received{receipt.amount ? `: ${receipt.amount} USDC` : ""}</p>
            {receipt.payer && <p className="text-muted">From <span className="font-mono">{short(receipt.payer)}</span> to Proof of Post. Confirmed on Solana devnet.</p>}
            {receipt.before !== undefined && receipt.after !== undefined && (
              <p>Proof of Post balance: <span className="font-mono text-muted">{receipt.before} USDC</span> → <span className="font-mono font-semibold text-ok">{receipt.after} USDC</span></p>
            )}
            <a className="inline-block underline underline-offset-2 text-muted hover:text-fg py-1" target="_blank" rel="noreferrer" href={`https://explorer.solana.com/tx/${receipt.signature}?cluster=devnet`}>
              View on Solana Explorer ↗
            </a>
          </div>
        </section>
      )}

      {modalOpen && stage !== "none" && (
        <div className="fixed inset-0 z-50 bg-fg/40 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Payment status">
          <div className="card max-w-sm w-full p-6 space-y-5 shadow-2xl">
            <h2 className="font-semibold text-lg">{stage === "confirmed" ? "Payment confirmed" : stage === "sent" ? "Payment sent" : "Approve in your wallet"}</h2>
            <ol className="space-y-3 text-sm">
              {([
                [`Approve ${price} USDC in your wallet`, stage === "opening" || stage === "approve"],
                ["Confirming on Solana…", stage === "sent"],
                ["Payment received. Writing your memo…", stage === "confirmed"],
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
            {walletNote && stage !== "confirmed" && <p className="text-sm text-muted">{walletNote}</p>}
            <button onClick={() => setModalOpen(false)} className="text-sm underline underline-offset-2 text-muted hover:text-fg py-2">Hide (the payment keeps going)</button>
          </div>
        </div>
      )}

      {phase === "running" && (
        <section className="rounded-[22px] bg-night text-band-fg p-5 sm:p-6 grid sm:grid-cols-[300px_1fr] gap-6 items-start">
          <div className="justify-self-center"><ReceiptRun steps={steps} subject={subject} amount={receipt?.amount} /></div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold flex items-center gap-2"><span className="spinner text-mint" aria-hidden /> The agent is checking {subject}</h2>
            <p className="mt-1 text-sm text-band-muted">Your receipt prints one line per stage. Every figure in the memo comes from CoinGecko and is checked before you see it.</p>
            <p className="mt-4 text-xs uppercase tracking-wider text-band-muted">Live log</p>
            <ol className="mt-2 space-y-1 text-[13px] text-band-muted" aria-live="polite">
              {steps.map((x, i) => (
                <li key={i} className={x.kind === "ok" ? "text-mint" : x.kind === "bad" ? "text-[#ffc9c3]" : "text-band-fg"}>
                  {x.kind === "ok" ? "✓" : x.kind === "bad" ? "✗" : "›"} {x.message}
                </li>
              ))}
              <li className="pulse-dot text-band-muted">› working…</li>
            </ol>
          </div>
        </section>
      )}

      {error && (
        <div className="card p-4 sm:p-5 shadow-[inset_0_0_0_1.5px_var(--bad)]" role="alert">
          <p className="text-bad font-semibold">{error.text}</p>
          {error.detail && (
            <details className="mt-2 text-sm text-muted">
              <summary className="cursor-pointer py-1">Details</summary>
              <p className="font-mono text-xs break-all mt-1">{error.detail}</p>
            </details>
          )}
        </div>
      )}

      {bundle && (
        <>
          <details className="card px-5 py-3 text-sm">
            <summary className="cursor-pointer text-muted hover:text-fg py-1">What the agent did ({plural(steps.length, "step", "steps")})</summary>
            <ol className="mt-2 space-y-1 text-fg">{steps.map((x, i) => <li key={i}>{x.kind === "ok" ? "✓" : x.kind === "bad" ? "✗" : "›"} {x.message}</li>)}</ol>
          </details>
          {watch && (
            <section className="card p-5 shadow-[inset_0_0_0_1.5px_var(--brand)]">
              <p className="font-semibold">Watch started: the agent re-checks this token every day for {watch.days} days.</p>
              <p className="text-sm text-muted">It runs on its own until {watch.endsAt.slice(0, 10)} and flags anything that changed. <a className="underline underline-offset-2 text-fg py-1" href={`/w/${watch.id}`}>Follow the watch →</a></p>
            </section>
          )}
          {changes && <ChangesCard changes={changes} />}
          <div ref={memoRef} className="scroll-mt-24"><MemoView bundle={bundle} /></div>
        </>
      )}
    </div>
  );
}
