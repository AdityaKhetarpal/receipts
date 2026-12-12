// One watched token: what was bought, and every daily re-check the agent ran on its own.

import type { WatchCheck, WatchMeta } from "@/lib/records";
import ChangesCard from "./ChangesCard";

const day = (iso: string) => iso.slice(0, 10);

export default function WatchTimeline({ meta, checks, now }: { meta: WatchMeta; checks: WatchCheck[]; now: string }) {
  const active = now < meta.endsAt;
  const left = Math.max(0, meta.days - checks.length);
  return (
    <div className="space-y-5" data-watch>
      <section className="card-soft p-5 sm:p-6 space-y-1">
        <p className="text-sm text-muted">Token</p>
        <p className="font-mono break-all">{meta.token}</p>
        <p className="text-sm">
          {active ? "Active" : "Ended"} · bought {day(meta.createdAt)} · runs until {day(meta.endsAt)} · {checks.length} of {meta.days} daily checks done
          {active && left ? `, ${left} to go` : ""}
        </p>
        <p className="text-sm">
          <a className="underline" href={`/m/${meta.firstMemoId}`}>First memo</a>
          {meta.payer ? <> · <a className="underline" href={`/wallet/${meta.payer}`}>All memos from this wallet</a></> : null}
          {" · "}
          <a className="underline" href={`https://explorer.solana.com/tx/${meta.signature}?cluster=devnet`} target="_blank" rel="noreferrer">Payment on Solana devnet</a>
        </p>
      </section>

      {checks.length === 0 ? (
        <p className="text-sm text-muted">The agent runs the first re-check at the next daily run (06:00 UTC, 11:30 IST).</p>
      ) : (
        [...checks].reverse().map((c) => (
          <div key={c.date} className="space-y-2" data-check={c.date}>
            <h2 className="text-base font-semibold">
              Check of {c.date.slice(0, 4)}-{c.date.slice(4, 6)}-{c.date.slice(6)} · memo {c.status} ·{" "}
              <a className="underline" href={`/m/${c.memoId}`}>open memo</a>
            </h2>
            {c.changes ? <ChangesCard changes={c.changes} title="What changed since the previous check" /> : null}
          </div>
        ))
      )}
    </div>
  );
}
