// Display formatting only. The verifier always checks the exact claim value;
// these helpers just make it readable on screen.
import type { Claim } from "./memo-schema";

export function formatValue(value: number | string, unit: Claim["unit"]): string {
  if (unit === "text" || typeof value === "string") return String(value);
  const v = value;
  switch (unit) {
    case "usd": {
      const abs = Math.abs(v);
      if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
      if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
      if (abs >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
      if (abs >= 1) return `$${v.toFixed(2)}`;
      return `$${v.toPrecision(3)}`;
    }
    case "pct":
      return `${v > 0 && v < 0.1 ? v.toPrecision(2) : v.toFixed(1)}%`;
    case "ratio":
      return Math.abs(v) >= 0.1 ? v.toFixed(2) : v.toPrecision(2);
    case "count":
      return Math.round(v).toLocaleString("en-US");
    case "percentile": {
      const n = Math.round(v);
      const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
      return `${n}${s} percentile`;
    }
    default:
      return String(v);
  }
}

export function shortAddr(a: string) {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}
