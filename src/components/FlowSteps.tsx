// The five stages of a run, always visible, so a user knows where they are.
// Labels are short enough to fit at 320px without being cut off.
export const FLOW = ["Token", "Pay", "Fetch data", "Check", "Memo"];

export default function FlowSteps({ current, done, free }: { current: number; done: boolean; free?: boolean }) {
  return (
    <ol className="grid grid-cols-5 gap-1.5 sm:gap-2" aria-label="Progress">
      {FLOW.map((title, i) => {
        const complete = done || i < current;
        const active = !done && i === current;
        const label = i === 1 && free ? "Free" : title;
        return (
          <li key={title} aria-current={active ? "step" : undefined} className="min-w-0">
            <div className={`h-1.5 rounded-full transition-colors duration-500 ${complete ? "bg-brand" : active ? "bg-brand/40 pulse-dot" : "bg-line"}`} />
            <p className={`mt-2 text-xs sm:text-sm font-semibold leading-tight ${complete || active ? "text-fg" : "text-muted"}`}>
              <span className="sr-only">{complete ? "Done: " : active ? "Now: " : "Next: "}</span>
              {complete ? "✓ " : `${i + 1} `}{label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
