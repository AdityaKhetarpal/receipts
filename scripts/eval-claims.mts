// Runs the claim-check test set: npm run eval:claims
// Each evals/claims/cases/*.json is a real post with hand-labelled verdicts (see evals/claims/README.md).
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { runCheck } from "../src/lib/claims/run";
import type { ClaimKind, Verdict } from "../src/lib/claims/types";

interface Case {
  source: string;
  url?: string;
  postedAt?: string;
  token: string;
  text: string;
  expected: { kind: ClaimKind; quote: string; verdict: Verdict }[];
}

const dir = path.resolve("evals/claims/cases");
const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
if (files.length === 0) {
  console.log("No cases yet. Add real posts to evals/claims/cases/ (see evals/claims/README.md).");
  process.exit(0);
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
let labelled = 0, found = 0, extra = 0, agreed = 0;
const misses: string[] = [];

for (const f of files) {
  const c = JSON.parse(await readFile(path.join(dir, f), "utf8")) as Case;
  const bundle = await runCheck({ text: c.text, url: c.url, postedAt: c.postedAt, token: c.token }, () => {});
  if (!bundle) {
    misses.push(`${f}: the run did not finish`);
    labelled += c.expected.length;
    continue;
  }
  const used = new Set<number>();
  for (const exp of c.expected) {
    labelled++;
    const i = bundle.results.findIndex((r, idx) => !used.has(idx) && r.claim.kind === exp.kind && (norm(r.claim.quote).includes(norm(exp.quote)) || norm(exp.quote).includes(norm(r.claim.quote))));
    if (i < 0) {
      misses.push(`${f}: not found: ${exp.kind} "${exp.quote}"`);
      continue;
    }
    used.add(i);
    found++;
    const got = bundle.results[i].verdict;
    if (got === exp.verdict) agreed++;
    else misses.push(`${f}: "${exp.quote}" expected ${exp.verdict}, got ${got} (${bundle.results[i].reason})`);
  }
  extra += bundle.results.length - used.size;
  console.log(`${f}: ${bundle.results.length} claims, ${used.size} matched labels`);
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "n/a");
console.log(`\nPosts: ${files.length}`);
console.log(`Claims found: ${found} of ${labelled} labelled (${pct(found, labelled)}), ${extra} extra`);
console.log(`Verdicts that match the label: ${agreed} of ${found} found (${pct(agreed, found)})`);
if (misses.length) console.log(`\nMismatches:\n- ${misses.join("\n- ")}`);
