import Link from "next/link";

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M6.5 11.2l3 3 6-6.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const LINKS = [
  { href: "/check", label: "Check a claim" },
  { href: "/#what", label: "What you get" },
  { href: "/#how", label: "How it's checked" },
  { href: "/#break", label: "Try to break it" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export function Nav() {
  return (
    <header className="sticky top-0 z-40 px-[max(1.5vw,10px)] pt-3">
      <div className="mx-auto max-w-[1380px] h-[60px] pl-4 sm:pl-5 pr-2 rounded-2xl bg-white/95 backdrop-blur shadow-[0_0_0_1px_var(--line),0_8px_24px_-12px_rgba(60,30,10,.18)] flex items-center gap-4 sm:gap-7">
        <Link href="/" className="flex items-center gap-2.5 font-semibold text-lg tracking-tight">
          <Logo /> Proof of Post
        </Link>
        <nav aria-label="Main" className="hidden lg:flex items-center gap-6 text-[15px] text-muted">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="py-2 hover:text-fg">{l.label}</Link>)}
          <a href="https://github.com/AdityaKhetarpal/receipts" target="_blank" rel="noreferrer" className="py-2 hover:text-fg">GitHub</a>
        </nav>
        <span className="flex-1" />
        <Link href="/#top" className="btn !min-h-[44px] !px-5 text-[15px]">Get a memo</Link>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-bg">
      <div className="mx-auto max-w-[1220px] px-5 sm:px-8 py-8 flex flex-wrap justify-between gap-x-6 gap-y-3 text-sm text-muted">
        <span>
          Data by <a className="underline underline-offset-2 py-1 hover:text-fg" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
          {" · "}Payments on Solana devnet · Every figure checked by code
        </span>
        <span className="flex gap-5">
          <a className="underline underline-offset-2 py-1 hover:text-fg" href="https://github.com/AdityaKhetarpal/receipts" target="_blank" rel="noreferrer">Source on GitHub</a>
          <span>Not financial advice</span>
        </span>
      </div>
    </footer>
  );
}

/** Section heading used across pages. */
export function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={`text-sm font-semibold ${dark ? "text-mint" : "text-acc"}`}>{children}</p>;
}
