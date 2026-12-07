// The five stages of a run, always visible, so a user knows where they are.
export const FLOW = [
  { title: "Pick a token", hint: "Paste a mint address" },
  { title: "Pay", hint: "USDC on Solana devnet" },
  { title: "Collect data", hint: "CoinGecko → ledger" },
  { title: "Verify", hint: "Code checks each figure" },
  { title: "Memo", hint: "With receipts" },
];

export default function FlowSteps({ current, done, free }: { current: number; done: boolean; free?: boolean }) {
  return (
    <ol className="grid grid-cols-5 gap-1.5 sm:gap-2" aria-label="Progress">
      {FLOW.map((s, i) => {
        const complete = done || i < current;
        const active = !done && i === current;
        return (
          <li key={s.title} aria-current={active ? "step" : undefined} className="min-w-0">
            <div className={`h-1 rounded-full transition-colors duration-500 ${complete ? "bg-ok" : active ? "bar-live" : "bg-line"}`} />
            <p className={`mt-2 text-[11px] sm:text-xs font-semibold truncate ${complete ? "text-ok" : active ? "text-fg" : "text-muted"}`}>
              {complete ? "✓ " : `${i + 1}. `}{i === 1 && free ? "Free run" : s.title}
            </p>
            <p className="hidden sm:block text-[11px] text-muted truncate">{i === 1 && free ? "Payments off here" : s.hint}</p>
          </li>
        );
      })}
    </ol>
  );
}
