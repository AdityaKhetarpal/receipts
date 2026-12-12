// The screen you see while the agent works: a paper receipt that prints one line for each
// stage as it finishes. It only shows real progress: every line comes from events the
// server actually sent (payment confirmed, data saved, figures calculated, memo checked).

type Step = { message: string; kind: "step" | "ok" | "bad" };

type Line = { label: string; value?: string; done: boolean };

function linesFrom(steps: Step[], amount?: string | number): Line[] {
  const find = (re: RegExp) => {
    for (const s of steps) {
      const m = s.message.match(re);
      if (m) return m;
    }
    return null;
  };
  const paid = find(/^Payment confirmed|^Loaded the saved/);
  const data = find(/^Saved (\d+) answers/);
  const similar = find(/^Fetching data for (\d+) similar/);
  const noSimilar = find(/no similar tokens|No other Solana tokens/);
  const figures = find(/^Calculated (\d+) figures/);
  const writing = find(/^Checking every figure|didn't match|matches its source/);
  const verified = find(/^Every figure matches its source/);
  return [
    { label: "Payment on Solana", value: paid ? (amount ? `${amount} USDC` : "paid") : undefined, done: !!paid },
    { label: "Market data from CoinGecko", value: data ? `${data[1]} answers` : undefined, done: !!data },
    { label: "Similar tokens compared", value: similar ? similar[1] : noSimilar ? "none" : undefined, done: !!(data && (similar || noSimilar)) },
    { label: "Figures worked out in code", value: figures ? figures[1] : undefined, done: !!figures },
    { label: "Memo written", value: writing ? "done" : undefined, done: !!writing },
    { label: "Every figure checked", value: verified ? "matches" : undefined, done: !!verified },
  ];
}

export default function ReceiptRun({ steps, subject, amount }: { steps: Step[]; subject: string; amount?: string | number }) {
  const lines = linesFrom(steps, amount);
  const current = lines.findIndex((l) => !l.done);
  const allDone = current === -1;
  const shown = allDone ? lines.length : current + 1;
  return (
    <div className="receipt-paper w-full max-w-[300px] text-[#241a14]" role="img"
      aria-label={allDone ? "Receipt complete: every figure checked" : `${current} of ${lines.length} stages done`}>
      <div className="px-5 pt-5 pb-4 font-mono text-[12.5px] leading-snug">
        <p className="text-center font-bold tracking-[0.18em] text-[13px]">PROOF OF POST</p>
        <p className="text-center text-[#7a6a5e] mt-0.5">Memo for {subject}</p>
        <div className="border-t border-dashed border-[#c9b9ab] my-3" />
        <ol className="space-y-2">
          {lines.slice(0, shown).map((l, i) => (
            <li key={l.label} className="receipt-line flex items-baseline gap-1.5">
              <span className={l.done ? "" : "text-[#7a6a5e]"}>{l.label}</span>
              <span className="flex-1 border-b border-dotted border-[#c9b9ab] translate-y-[-3px]" aria-hidden />
              {l.done
                ? <span className="font-semibold whitespace-nowrap">{l.value} <span className="text-[#168c50]">✓</span></span>
                : <span className="spinner !size-3 text-[#ff5a1f]" aria-label="working" />}
              {i === current && <span className="sr-only">in progress</span>}
            </li>
          ))}
        </ol>
        <div className="border-t border-dashed border-[#c9b9ab] mt-3 pt-3 min-h-[44px] grid place-items-center">
          {allDone
            ? <span className="receipt-stamp">VERIFIED</span>
            : <span className="text-[#7a6a5e]">Printing as the agent works…</span>}
        </div>
      </div>
    </div>
  );
}
