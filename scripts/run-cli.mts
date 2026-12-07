// Run the whole agent from the terminal and save the receipt bundle.
// Usage: npx tsx --env-file=.env scripts/run-cli.mts <mint> [out.json]
import { writeFileSync } from "node:fs";
import { runReceipts } from "../src/lib/run";

const address = process.argv[2];
if (!address) { console.error("Usage: npx tsx --env-file=.env scripts/run-cli.mts <mint> [out.json]"); process.exit(2); }
const bundle = await runReceipts(address, (e) => {
  if (e.type === "step") console.log("›", e.message);
  if (e.type === "attempt") console.log(e.passed ? `✓ draft ${e.attempt} verified` : `✗ draft ${e.attempt} rejected:\n  - ${e.failures.join("\n  - ")}`);
});
const out = process.argv[3] ?? `receipt-${address.slice(0, 6)}.json`;
writeFileSync(out, JSON.stringify(bundle, null, 2));
console.log(`\n${bundle.status.toUpperCase()} · ${bundle.memo.claims.length} claims · saved ${out}`);
for (const s of bundle.memo.sections) console.log(`\n[${s.key}] ${s.prose}`);
