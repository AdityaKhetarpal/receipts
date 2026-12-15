"use client";

// Phones don't have wallet extensions. When someone taps Pay on a phone outside a wallet app,
// this sheet reopens the same page inside Phantom, Solflare or Backpack, where the wallet is built in
// and connects in one tap. (Privy's own mobile hand-off fails inside in-app browsers.)

import { useEffect, useState } from "react";

// Wallets whose apps can open a page in their own browser and pay on Solana devnet.
// Logos are each company's own app icon (from their official wallet-adapter packages).

export const OPEN_IN_WALLET = "pop:open-in-wallet";

/** A phone or tablet. */
export function isMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** A Solana wallet is already built into this browser (we're inside a wallet app, or an extension). */
export function hasInjectedSolana(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { phantom?: { solana?: unknown }; solana?: unknown; solflare?: unknown; backpack?: unknown };
  return !!(w.phantom?.solana || w.solana || w.solflare || w.backpack);
}

function links(url: string) {
  const u = encodeURIComponent(url);
  const ref = encodeURIComponent(new URL(url).origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${u}?ref=${ref}`, logo: "/wallets/phantom.svg" },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${u}?ref=${ref}`, logo: "/wallets/solflare.svg" },
    { name: "Backpack", href: `https://backpack.app/ul/v1/browse/${u}?ref=${ref}`, logo: "/wallets/backpack.png" },
  ];
}

export default function OpenInWallet() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked */ }
  };

  useEffect(() => {
    const show = () => { setUrl(window.location.href); setOpen(true); };
    window.addEventListener(OPEN_IN_WALLET, show);
    return () => window.removeEventListener(OPEN_IN_WALLET, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  if (!open || !url) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40" onClick={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="oiw-title"
        className="w-full sm:max-w-[400px] rounded-t-[22px] sm:rounded-[22px] bg-white p-6 pb-8 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 id="oiw-title" className="text-lg font-semibold">Open in your wallet app</h2>
          <button type="button" aria-label="Close" className="grid place-items-center size-8 rounded-full bg-[#f2eeea] text-muted" onClick={() => setOpen(false)}>✕</button>
        </div>
        <p className="mt-1 text-sm text-muted">This page reopens inside the app, where you can pay on Solana devnet.</p>
        <div className="mt-5 grid gap-2.5">
          {links(url).map((w) => (
            <a key={w.name} href={w.href}
              className="flex items-center gap-3 h-12 px-4 rounded-[12px] shadow-[inset_0_0_0_1px_var(--line-2)] font-medium hover:bg-black/[.03]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.logo} alt="" aria-hidden width={28} height={28} className="size-7 rounded-[8px]" />
              Open in {w.name}
              <span className="ml-auto text-muted" aria-hidden>→</span>
            </a>
          ))}
          <button type="button" onClick={copy}
            className="flex items-center gap-3 h-12 px-4 rounded-[12px] shadow-[inset_0_0_0_1px_var(--line-2)] font-medium text-left hover:bg-black/[.03]">
            <span aria-hidden className="grid place-items-center size-7 rounded-[8px] bg-[#f2eeea] text-fg">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>
            </span>
            {copied ? "Link copied" : "Another wallet? Copy this page's link"}
          </button>
        </div>
        <p className="mt-3 text-xs text-muted">With another wallet, paste the link into its built-in browser. Your wallet needs to be on Solana devnet.</p>
      </div>
    </div>
  );
}
