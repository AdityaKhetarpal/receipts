import Link from "next/link";

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M6.5 11.2l3 3 6-6.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export { default as Nav } from "./NavBar";
import BrandMark from "./BrandMark";
import { GITHUB, GitHubIcon } from "./NavBar";
import DemoVideoButton, { XIcon } from "./DemoVideo";

export const X_PROFILE = "https://x.com/0xAditya_k";

const FOOT = [
  { title: "Product", links: [{ href: "/#top", label: "Check a token" }, { href: "/check", label: "Check a claim" }, { href: "/examples", label: "Examples" }, { href: "/pricing", label: "Pricing" }] },
  { title: "Trust", links: [{ href: "/how", label: "How it works" }, { href: "/how#break", label: "Try to break it" }, { href: "/how#data", label: "Data sources" }, { href: "/faq", label: "FAQ" }] },
  { title: "Built with", links: [{ href: "https://www.coingecko.com/en/api", label: "CoinGecko API", ext: true }, { href: "https://solana.com", label: "Solana", ext: true }, { href: GITHUB, label: "GitHub", ext: true }] },
];

export function Footer({ demoInBody = false }: { demoInBody?: boolean } = {}) {
  return (
    <footer className="mt-auto border-t border-line bg-bg">
      <div className="mx-auto max-w-[1180px] px-5 sm:px-8 pt-16 pb-10">
        <div className="grid gap-12 md:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
          <div className="max-w-[300px]">
            <Link href="/" className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em]"><BrandMark /> Proof of Post</Link>
            <p className="mt-4 text-sm text-muted leading-relaxed">Solana token memos where every number is checked against its source.</p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-muted">
              <span className="relative flex size-2"><span className="absolute inset-0 rounded-full bg-[#1f8a4c] opacity-60 animate-ping" /><span className="relative size-2 rounded-full bg-[#1f8a4c]" /></span>
              Live on Solana devnet
            </p>
            <div className={`mt-5 text-sm font-medium ${demoInBody ? "hidden sm:block" : ""}`}><DemoVideoButton /></div>
          </div>
          {FOOT.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{col.title}</p>
              <ul className="mt-4 grid gap-2.5 text-sm">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {"ext" in l
                      ? <a href={l.href} target="_blank" rel="noreferrer" className="text-fg/80 hover:text-fg transition-colors">{l.label}</a>
                      : <Link href={l.href} prefetch className="text-fg/80 hover:text-fg transition-colors">{l.label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-14 pt-6 border-t border-line flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
          <p>© 2026 Proof of Post · Data by CoinGecko · Not financial advice</p>
          <div className="flex items-center gap-4">
            <a href={GITHUB} target="_blank" rel="noreferrer" aria-label="Source on GitHub" className="hover:text-fg transition-colors"><GitHubIcon size={16} /></a>
            <a href={X_PROFILE} target="_blank" rel="noreferrer" aria-label="Aditya on X" className="hover:text-fg transition-colors"><XIcon size={15} /></a>
          </div>
        </div>
      </div>
      <div aria-hidden className="footer-word">Proof of Post</div>
    </footer>
  );
}

/** Section heading used across pages. */
export function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={`text-sm font-semibold ${dark ? "text-mint" : "text-acc"}`}>{children}</p>;
}

/** The ember band every page opens with, so inner pages carry the home page's look. */
export function PageHero({ eyebrow, title, children, compact }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode; compact?: boolean }) {
  return (
    <section className={`ember on-dark mx-[max(1.5vw,10px)] mt-3 rounded-[28px] sm:rounded-[36px] px-[max(4vw,16px)] ${compact ? "pt-12 pb-20 sm:pt-16 sm:pb-24" : "pt-14 pb-16 sm:pt-20 sm:pb-20"} overflow-hidden`}>
      <div className="mx-auto max-w-[880px] text-center flex flex-col items-center">
        <p className="text-sm font-semibold text-[#ffe1cf] tracking-wide">{eyebrow}</p>
        <h1 className="mt-3 text-[38px] sm:text-6xl font-bold leading-[1] tracking-[-0.045em] text-balance">{title}</h1>
        {children ? <div className="mt-5 text-lg text-[#ffe1cf] leading-relaxed max-w-[620px] text-balance">{children}</div> : null}
      </div>
    </section>
  );
}
