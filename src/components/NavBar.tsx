"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePayer } from "./wallet/payer";

const LINKS = [
  { href: "/check", label: "Check a claim" },
  { href: "/#how", label: "How it works" },
  { href: "/#example", label: "Examples" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];
const GITHUB = "https://github.com/AdityaKhetarpal/receipts";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function Mark() {
  return (
    <span className="nav-mark" aria-hidden>
      <svg width="14" height="14" viewBox="0 0 22 22"><path d="M5.5 11.4l3.6 3.6 7.4-7.8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const payer = usePayer();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const wallet = payer.kind === "privy" && (
    payer.address ? (
      <button type="button" className="nav-wallet" onClick={() => payer.disconnect?.()} title="Disconnect wallet">
        <span className="nav-dot" aria-hidden /> <span className="font-mono">{short(payer.address)}</span>
      </button>
    ) : (
      <button type="button" className="nav-wallet" onClick={() => payer.connect().catch(() => {})}>Connect wallet</button>
    )
  );

  return (
    <header className="sticky top-0 z-40 px-[max(1.5vw,10px)] pt-3">
      <div className={`nav-shell ${scrolled || open ? "is-scrolled" : ""}`}>
        <div className="flex items-center gap-3 sm:gap-6 h-full">
          <Link href="/" className="flex items-center gap-2.5 font-semibold text-[17px] tracking-tight text-white shrink-0" onClick={() => setOpen(false)}>
            <Mark /> Proof of Post
          </Link>
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 text-[15px]">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="nav-link">{l.label}</Link>
            ))}
          </nav>
          <span className="flex-1" />
          <a href={GITHUB} target="_blank" rel="noreferrer" className="nav-icon hidden sm:inline-flex" aria-label="Source on GitHub"><GitHubIcon /></a>
          <span className="hidden md:contents">{wallet}</span>
          <Link href="/#top" className="nav-cta" onClick={() => setOpen(false)}>Get a memo</Link>
          <button type="button" className="nav-icon lg:hidden" aria-expanded={open} aria-controls="nav-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
            <span className={`nav-burger ${open ? "is-open" : ""}`} aria-hidden><i /><i /></span>
          </button>
        </div>
        {open && (
          <nav id="nav-menu" aria-label="Main" className="lg:hidden pb-3 pt-1 grid gap-1 text-[16px]">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="nav-link !py-3 !px-3" onClick={() => setOpen(false)}>{l.label}</Link>
            ))}
            <a href={GITHUB} target="_blank" rel="noreferrer" className="nav-link !py-3 !px-3 sm:hidden">Source on GitHub</a>
            {wallet && <div className="md:hidden pt-2">{wallet}</div>}
          </nav>
        )}
      </div>
    </header>
  );
}
