// "What changed since your last memo". Every row shows the figure in both memos
// and where each came from (ledger id and JSON path in that memo), so a change is
// as checkable as the figures themselves. Plain markup; styled by the theme.

import type { ChangeItem, Changes, FigureValue } from "@/lib/changes";
import { formatValue } from "@/lib/format";

const when = (iso: string) => `${iso.replace("T", " ").slice(0, 16)} UTC`;

function show(v: FigureValue, unit: ChangeItem["unit"]): string {
  if (v.value === null || v.value === undefined) return "n/a";
  return formatValue(v.value, unit === "text" ? "text" : unit);
}

function deltaText(i: ChangeItem): string {
  if (i.unit === "text") return i.before.value === i.after.value ? "no change" : "changed";
  if (i.delta === null) return "n/a";
  if (i.delta === 0) return "no change";
  if (i.unit === "pct") return `${i.delta > 0 ? "+" : ""}${i.delta.toFixed(1)} pts`;
  if (i.deltaPct === null) return "n/a";
  return `${i.deltaPct > 0 ? "+" : ""}${i.deltaPct.toFixed(1)}%`;
}

const src = (v: FigureValue) => (v.path ? `${v.ref} · ${v.path}` : v.ref);

export default function ChangesCard({ changes, title }: { changes: Changes; title?: string }) {
  const { previous, current, items, flags, verdict } = changes;
  return (
    <section className="panel p-5 space-y-4" data-changes aria-labelledby="changes-h">
      <header>
        <h2 id="changes-h" className="text-lg font-semibold">{title ?? "What changed since your last memo"}</h2>
        <p className="text-sm text-muted">
          <a href={`/m/${previous.memoId}`} className="underline">Memo of {when(previous.createdAt)}</a> compared with{" "}
          <a href={`/m/${current.memoId}`} className="underline">memo of {when(current.createdAt)}</a>. Verdict: {verdict.before} → {verdict.after}.
        </p>
      </header>

      {flags.length ? (
        <ul className="space-y-1" data-flags>
          {flags.map((f) => (
            <li key={f.key} data-level={f.level} className={f.level === "red" ? "text-bad" : "text-warn"}>
              <strong>{f.level === "red" ? "Red flag" : "Watch"}:</strong> {f.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm" data-flags-none>No rule-based flags: nothing moved past the thresholds.</p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 pr-3 font-medium">Figure</th>
              <th className="py-1 pr-3 font-medium">Before</th>
              <th className="py-1 pr-3 font-medium">Now</th>
              <th className="py-1 pr-3 font-medium">Change</th>
              <th className="py-1 font-medium">Sources (before / now)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.key} className="border-t border-white/10 align-top">
                <td className="py-1.5 pr-3">{i.label}</td>
                <td className="py-1.5 pr-3 tabular-nums">{show(i.before, i.unit)}</td>
                <td className="py-1.5 pr-3 tabular-nums">{show(i.after, i.unit)}</td>
                <td className="py-1.5 pr-3 tabular-nums">{deltaText(i)}</td>
                <td className="py-1.5 font-mono text-xs text-muted">{src(i.before)} / {src(i.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Data by CoinGecko API. Flags are fixed rules in code (src/lib/changes.ts), not model opinions.</p>
    </section>
  );
}
