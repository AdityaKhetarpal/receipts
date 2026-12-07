import Link from "next/link";

export function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/75 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid place-items-center size-7 rounded-md bg-paper text-paper-ink text-sm font-black">R</span>
          Receipts
        </Link>
        <nav className="hidden sm:flex items-center gap-5 text-sm text-muted">
          <Link href="/#how" className="hover:text-fg">How it works</Link>
          <Link href="/#examples" className="hover:text-fg">Examples</Link>
          <a href="https://github.com/AdityaKhetarpal/receipts" target="_blank" rel="noreferrer" className="hover:text-fg">GitHub</a>
        </nav>
        <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-muted">
          <span className="size-1.5 rounded-full bg-ok" /> Solana devnet
        </span>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line/60">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
        <span>Data by <a className="underline hover:text-fg" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a></span>
        <span>Payments on Solana devnet with USDC</span>
        <span>Every figure checked by code, not by a model</span>
        <span className="sm:ml-auto">Research aid, not financial advice</span>
      </div>
    </footer>
  );
}
