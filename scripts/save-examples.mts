// Run the agent for each example token that has no saved receipt yet, save it to
// public/examples/<slug>.json and mark it saved in src/lib/examples.json.
// Usage: npx tsx --env-file=.env scripts/save-examples.mts [slug ...]
// With no slugs it runs every example that isn't saved yet. Only verified memos are saved.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runReceipts } from "../src/lib/run";
import type { Example } from "../src/lib/examples";

const root = path.join(import.meta.dirname, "..");
const listFile = path.join(root, "src/lib/examples.json");
const list: Example[] = JSON.parse(readFileSync(listFile, "utf8"));

const wanted = process.argv.slice(2);
const todo = wanted.length ? list.filter((e) => wanted.includes(e.slug)) : list.filter((e) => !e.saved);
const unknown = wanted.filter((s) => !list.some((e) => e.slug === s));
if (unknown.length) { console.error(`Unknown example: ${unknown.join(", ")}`); process.exit(2); }
if (todo.length === 0) { console.log("Every example already has a saved receipt."); process.exit(0); }

let failed = 0;
for (const ex of todo) {
  console.log(`\n=== ${ex.label} (${ex.name}) ${ex.address}`);
  try {
    const bundle = await runReceipts(ex.address, (e) => { if (e.type === "step") console.log("›", e.message); });
    if (bundle.status !== "verified") { console.log(`✗ ${ex.label}: memo NOT VERIFIED, not saved`); failed++; continue; }
    writeFileSync(path.join(root, "public/examples", `${ex.slug}.json`), JSON.stringify(bundle, null, 2) + "\n");
    ex.saved = true;
    // Keep CoinGecko's logo for the token, so the site can show it beside the name.
    const token = bundle.ledger.find((e) => e.kind === "api" && e.role === "token") as { response?: { data?: { attributes?: { image_url?: string } } } } | undefined;
    const logo = token?.response?.data?.attributes?.image_url;
    if (logo && /^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//.test(logo)) ex.logo = logo;
    writeFileSync(listFile, JSON.stringify(list, null, 2) + "\n");
    console.log(`✓ ${ex.label}: VERIFIED · ${bundle.memo.claims.length} claims · saved public/examples/${ex.slug}.json`);
  } catch (err) {
    console.log(`✗ ${ex.label}: ${(err as Error).message}`);
    failed++;
  }
}
console.log(failed ? `\n${failed} example(s) not saved.` : "\nAll done. Run npm test, then commit public/examples and src/lib/examples.json.");
process.exit(failed ? 1 : 0);
