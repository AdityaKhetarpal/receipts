// The screen you see while the agent works: a radar sweeps, and each of the six checks
// lights up when the agent has the data for it. It only shows real progress: blips light
// on events the server actually sent (data fetched, figures calculated, memo checked).

const BLIPS = [
  { label: "Holders", x: 0.30, y: 0.28 },
  { label: "Mint", x: 0.72, y: 0.24 },
  { label: "Freeze", x: 0.82, y: 0.58 },
  { label: "Liquidity", x: 0.58, y: 0.80 },
  { label: "Pools", x: 0.24, y: 0.72 },
  { label: "Trend", x: 0.16, y: 0.46 },
];

export default function RadarRun({ lit, checked, stopped }: { lit: number; checked: boolean; stopped?: boolean }) {
  const S = 260;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[260px] h-auto" role="img"
      aria-label={stopped ? "Stopped" : checked ? "All six checks done" : `${lit} of 6 checks have their data`}>
      <defs>
        <radialGradient id="rr-bg"><stop offset="0" stopColor="#174d3a" /><stop offset="1" stopColor="#0f3b2c" /></radialGradient>
        <linearGradient id="rr-sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c9f0d7" stopOpacity="0" /><stop offset="1" stopColor="#c9f0d7" stopOpacity=".45" />
        </linearGradient>
      </defs>
      <circle cx={S / 2} cy={S / 2} r={S / 2 - 2} fill="url(#rr-bg)" />
      {[0.33, 0.66].map((f) => <circle key={f} cx={S / 2} cy={S / 2} r={(S / 2 - 2) * f} fill="none" stroke="#c9f0d7" strokeOpacity=".2" />)}
      <line x1={S / 2} y1="4" x2={S / 2} y2={S - 4} stroke="#c9f0d7" strokeOpacity=".15" />
      <line x1="4" y1={S / 2} x2={S - 4} y2={S / 2} stroke="#c9f0d7" strokeOpacity=".15" />
      {!stopped && !checked && (
        <g className="radar-sweep">
          <path d={`M${S / 2} ${S / 2} L${S - 2} ${S / 2} A${S / 2 - 2} ${S / 2 - 2} 0 0 0 ${S / 2 + (S / 2 - 2) * Math.cos(-0.9)} ${S / 2 + (S / 2 - 2) * Math.sin(-0.9)} Z`} fill="url(#rr-sweep)" />
        </g>
      )}
      {BLIPS.map((b, i) => {
        const on = checked || i < lit;
        const cx = b.x * S, cy = b.y * S;
        return (
          <g key={b.label}>
            {on && !checked && !stopped && <circle className="radar-ping" cx={cx} cy={cy} r="5" fill="none" stroke="#c9f0d7" />}
            <circle cx={cx} cy={cy} r={on ? 5 : 3.5} fill={on ? "#c9f0d7" : "#5f8a78"} />
            <text x={cx} y={cy - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill={on ? "#eaf5ef" : "#a9c7b8"}>{b.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
