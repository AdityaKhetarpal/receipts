// The ledger is the single source of truth for a Proof of Post run.
// Every CoinGecko response is logged here verbatim, and every derived metric
// records its formula and the exact ledger inputs it was computed from.
// The LLM only ever sees (a digest of) this ledger, and the verifier only
// ever checks claims against it.

export type Unit = "usd" | "pct" | "ratio" | "count" | "percentile" | "text";

export interface ApiEntry {
  id: string; // "A1", "A2", ...
  kind: "api";
  role: string; // what this call is for: token, info, top_holders, pools, ohlcv_day, ...
  endpoint: string; // path template, e.g. /onchain/networks/{network}/tokens/{address}/info
  path: string; // concrete path that was called (no host, no key)
  params: Record<string, string | number>;
  timestamp: string; // ISO time the response was received
  status: number; // HTTP status
  response: unknown; // raw JSON body, untouched
}

export interface DerivedInput {
  ref: string; // ledger id of the input ("A3" or "D:...")
  path: string; // JSON path inside that entry ("" for a derived input)
  value: number | string | null; // the value that was read, for audit
}

export interface DerivedEntry {
  id: string; // "D:<name>"
  kind: "derived";
  name: string;
  description: string;
  formula: string;
  inputs: DerivedInput[];
  value: number | null; // null when inputs were missing
  unit: Unit;
  note?: string; // e.g. why a value is null, or which fallback was used
  timestamp: string;
}

export type LedgerEntry = ApiEntry | DerivedEntry;

export class Ledger {
  entries: LedgerEntry[] = [];
  private apiCount = 0;

  constructor(entries: LedgerEntry[] = []) {
    this.entries = [...entries];
    this.apiCount = entries.filter((e) => e.kind === "api").length;
  }

  addApi(e: Omit<ApiEntry, "id" | "kind">): ApiEntry {
    const entry: ApiEntry = { id: `A${++this.apiCount}`, kind: "api", ...e };
    this.entries.push(entry);
    return entry;
  }

  addDerived(e: Omit<DerivedEntry, "id" | "kind" | "timestamp">): DerivedEntry {
    const entry: DerivedEntry = {
      id: `D:${e.name}`,
      kind: "derived",
      timestamp: new Date().toISOString(),
      ...e,
    };
    this.entries = this.entries.filter((x) => x.id !== entry.id);
    this.entries.push(entry);
    return entry;
  }

  get(id: string): LedgerEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  api(id: string): ApiEntry | undefined {
    const e = this.get(id);
    return e?.kind === "api" ? e : undefined;
  }

  byRole(role: string): ApiEntry | undefined {
    return this.entries.find((e): e is ApiEntry => e.kind === "api" && e.role === role);
  }

  derived(name: string): DerivedEntry | undefined {
    const e = this.get(`D:${name}`);
    return e?.kind === "derived" ? e : undefined;
  }

  toJSON() {
    return this.entries;
  }
}

// ---------- JSON path helpers ----------
// Paths look like: data.attributes.holders[0].percentage
// or data.attributes.ohlcv_list[7][4]

export function parsePath(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  const re = /([^.[\]]+)|\[(\d+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(path)) !== null) {
    if (m[1] !== undefined) out.push(m[1]);
    else out.push(Number(m[2]));
  }
  return out;
}

export function resolvePath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of parsePath(path)) {
    if (cur === null || cur === undefined) return undefined;
    if (typeof key === "number") {
      if (!Array.isArray(cur)) return undefined;
      cur = cur[key];
    } else {
      if (typeof cur !== "object") return undefined;
      cur = (cur as Record<string, unknown>)[key];
    }
  }
  return cur;
}

// CoinGecko returns many numbers as strings ("0.000001965"). Convert safely.
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
