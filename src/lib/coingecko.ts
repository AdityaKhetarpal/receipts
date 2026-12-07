// Thin CoinGecko REST client. Every call is written to the ledger,
// including failures, so the memo can say "data unavailable" honestly.
// Endpoints confirmed against docs.coingecko.com (Dec 2026).

import { Ledger, type ApiEntry } from "./ledger";

const HOSTS = {
  pro: { base: "https://pro-api.coingecko.com/api/v3", header: "x-cg-pro-api-key" },
  demo: { base: "https://api.coingecko.com/api/v3", header: "x-cg-demo-api-key" },
} as const;

export type Plan = keyof typeof HOSTS;

export function cgConfig() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set. Copy .env.example to .env and add your key.");
  const plan = (process.env.COINGECKO_API_PLAN ?? "pro") as Plan;
  if (!(plan in HOSTS)) throw new Error(`COINGECKO_API_PLAN must be "pro" or "demo", got "${plan}"`);
  return { key, plan, ...HOSTS[plan] };
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vars[k] ?? "").replace(/%2C/g, ","));
}

/**
 * Call a CoinGecko endpoint and log the response to the ledger.
 * @param endpoint path template, e.g. "/onchain/networks/{network}/tokens/{address}/info"
 */
export async function cgGet(
  ledger: Ledger,
  role: string,
  endpoint: string,
  pathVars: Record<string, string>,
  params: Record<string, string | number> = {},
): Promise<ApiEntry> {
  const { key, base, header } = cgConfig();
  const path = fill(endpoint, pathVars);
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const url = `${base}${path}${qs ? `?${qs}` : ""}`;

  let status = 0;
  let response: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { [header]: key, accept: "application/json" },
        cache: "no-store",
      });
      status = res.status;
      response = await res.json().catch(() => ({ error: "non-JSON response" }));
      if (status !== 429 && status < 500) break;
    } catch (err) {
      status = 0;
      response = { error: err instanceof Error ? err.message : String(err) };
    }
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }

  return ledger.addApi({
    role,
    endpoint,
    path,
    params: { ...pathVars, ...params },
    timestamp: new Date().toISOString(),
    status,
    response,
  });
}

export const ok = (e: ApiEntry | undefined) => !!e && e.status === 200;
