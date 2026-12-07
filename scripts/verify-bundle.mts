// Re-verify a downloaded Receipts bundle offline. No API keys, no network, no LLM.
// Usage: npx tsx scripts/verify-bundle.mts receipt.json
import { readFileSync } from "node:fs";
import { Ledger } from "../src/lib/ledger";
import { verifyMemo } from "../src/lib/verifier";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npx tsx scripts/verify-bundle.mts <receipt.json>");
  process.exit(2);
}
const bundle = JSON.parse(readFileSync(file, "utf8"));
const report = verifyMemo(bundle.memo, new Ledger(bundle.ledger));

for (const c of report.claimChecks) {
  console.log(`${c.status === "pass" ? "PASS" : "FAIL"}  ${c.id}  stated=${JSON.stringify(c.stated)}  source=${JSON.stringify(c.actual)}${c.reason ? `  (${c.reason})` : ""}`);
}
for (const p of report.proseIssues) console.log(`FAIL  prose/${p.section}  ${p.detail}`);
console.log(report.passed ? "\nVERIFIED: every figure matches the logged CoinGecko responses." : `\nNOT VERIFIED: ${report.failures.length} failure(s).`);
process.exit(report.passed ? 0 : 1);
