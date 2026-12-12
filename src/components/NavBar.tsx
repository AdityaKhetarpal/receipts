"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BrandMark from "./BrandMark";
import { usePayer } from "./wallet/payer";

const LINKS = [
  { href: "/check", label: "Check a claim" },
  { href: "/#how", label: "How it works" },
  { href: "/#example", label: "Examples" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];
export const GITHUB = "https://github.com/AdityaKhetarpal/receipts";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function GitHubIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const payer = usePayer();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  const wallet = payer.kind === "privy" && (
    payer.address ? (
      <button type="button" className="hdr-btn-outline" onClick={() => payer.disconnect?.()} title="Disconnect wallet">
        <span className="size-1.5 rounded-full bg-[#1f8a4c]" aria-hidden /><span className="font-mono text-[13px]">{short(payer.address)}</span>
      </button>
    ) : (
      <button type="button" className="hdr-btn-outline" onClick={() => payer.connect().catch(() => {})}>Connect wallet</button>
    )
  );
  const close = () => setOpen(false);

  return (
    <header className={`hdr ${open ? "is-open" : scrolled ? "is-scrolled" : ""}`}>
      <div className="mx-auto max-w-[1180px] h-16 px-5 sm:px-8 flex items-center gap-8">
        <Link href="/" onClick={close} className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em] text-fg">
          <BrandMark /> Proof of Post
        </Link>
        <nav aria-label="Main" className="hidden lg:flex items-center gap-7">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="hdr-link">{l.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={GITHUB} target="_blank" rel="noreferrer" aria-label="Source on GitHub" className="hdr-icon hidden sm:grid"><GitHubIcon /></a>
          <span className="hidden md:contents">{wallet}</span>
          <Link href="/#top" onClick={close} className="hdr-btn">Get a memo</Link>
          <button type="button" className="hdr-icon hdr-menu-btn" aria-expanded={open} aria-controls="hdr-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
            <span className={`hdr-burger ${open ? "is-open" : ""}`} aria-hidden><i /><i /></span>
          </button>
        </div>
      </div>
      {open && (
        <div id="hdr-menu" className="lg:hidden fixed inset-x-0 top-16 bottom-0 bg-bg overflow-y-auto">
          <nav aria-label="Main" className="px-5 sm:px-8 py-4 grid">
            {LINKS.map((l) => <Link key={l.href} href={l.href} onClick={close} className="py-4 text-xl font-semibold tracking-tight border-b border-line">{l.label}</Link>)}
            <a href={GITHUB} target="_blank" rel="noreferrer" className="py-4 text-xl font-semibold tracking-tight border-b border-line flex items-center gap-3"><GitHubIcon size={20} /> GitHub</a>
            {wallet && <div className="pt-6 md:hidden">{wallet}</div>}
          </nav>
        </div>
      )}
    </header>
  );
}
