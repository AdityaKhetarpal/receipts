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

const FOOT = [
  { title: "Product", links: [{ href: "/#top", label: "Get a memo" }, { href: "/check", label: "Check a claim" }, { href: "/#example", label: "Examples" }, { href: "/#pricing", label: "Pricing" }] },
  { title: "Proof", links: [{ href: "/#how", label: "How it works" }, { href: "/#break", label: "Try to break it" }, { href: "/#data", label: "The data" }, { href: "/#faq", label: "FAQ" }] },
  { title: "Built with", links: [{ href: "https://www.coingecko.com/en/api", label: "CoinGecko API", external: true }, { href: "https://solana.com/docs", label: "Solana devnet", external: true }, { href: "https://github.com/AdityaKhetarpal/receipts", label: "Source on GitHub", external: true }] },
];

export function Footer() {
  return (
    <footer className="site-footer mt-auto">
      <div className="mx-auto max-w-[1220px] px-5 sm:px-8 pt-14 pb-8">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
          <div className="max-w-[340px]">
            <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-[17px] tracking-tight text-white">
              <span className="nav-mark" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 22 22"><path d="M5.5 11.4l3.6 3.6 7.4-7.8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              Proof of Post
            </Link>
            <p className="mt-4 text-[15px] leading-relaxed">Token research where every number comes with its source, checked by code before you see it.</p>
            <Link href="/#top" className="nav-cta mt-6">Get a memo</Link>
          </div>
          {FOOT.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="text-sm font-semibold text-white">{col.title}</p>
              <ul className="mt-3 grid gap-1 text-[15px]">
                {col.links.map((l) => (
                  <li key={l.href}>
                    {"external" in l
                      ? <a href={l.href} target="_blank" rel="noreferrer" className="foot-link">{l.label}</a>
                      : <Link href={l.href} className="foot-link">{l.label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
          <span>Data by CoinGecko · Payments on Solana devnet (test USDC)</span>
          <span>Not financial advice</span>
        </div>
      </div>
    </footer>
  );
}

/** Section heading used across pages. */
export function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={`text-sm font-semibold ${dark ? "text-mint" : "text-acc"}`}>{children}</p>;
}
