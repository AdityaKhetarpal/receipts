// Dev helper: run the data layer + metrics for one token and print derived metrics.
// Usage: npx tsx --env-file=.env scripts/collect-demo.ts <mint>
import { Ledger } from "../src/lib/ledger";
import { collect } from "../src/lib/collect";
import { computeMetrics } from "../src/lib/metrics";

const address = process.argv[2] ?? "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const ledger = new Ledger();
await collect(ledger, address, (m) => console.log("·", m));
computeMetrics(ledger);
for (const e of ledger.entries) {
  if (e.kind === "api") console.log(e.id, e.role, e.status, e.path);
  else console.log(e.id, e.value, e.unit, e.note ?? "");
}
