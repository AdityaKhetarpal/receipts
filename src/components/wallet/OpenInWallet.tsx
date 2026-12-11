"use client";

// Phones don't have wallet extensions. When someone taps Pay on a phone outside a wallet app,
// this sheet reopens the same page inside Phantom or Solflare, where the wallet is built in
// and connects in one tap. (Privy's own mobile hand-off fails inside in-app browsers.)

import { useEffect, useState } from "react";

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
    { name: "Phantom", href: `https://phantom.app/ul/browse/${u}?ref=${ref}`, color: "#ab9ff2" },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${u}?ref=${ref}`, color: "#ffc10b" },
  ];
}

export default function OpenInWallet() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");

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
              <span aria-hidden className="grid place-items-center size-[26px] rounded-[7px] text-[13px] font-bold text-[#141414]" style={{ background: w.color }}>{w.name[0]}</span>
              Open in {w.name}
              <span className="ml-auto text-muted" aria-hidden>→</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
