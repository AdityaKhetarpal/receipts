// Check a post from the command line, no server or payment needed:
//   npm run check:claim -- "<post text>" [x.com post link | ISO time] [token mint]
import { runCheck } from "../src/lib/claims/run";

const [text, when, token] = process.argv.slice(2);
if (!text) {
  console.error('Usage: npm run check:claim -- "<post text>" [x.com post link | ISO time] [token mint]');
  process.exit(2);
}
const isLink = when?.startsWith("http");
const bundle = await runCheck(
  { text, url: isLink ? when : null, postedAt: !isLink ? when ?? null : null, token: token ?? null },
  (e) => {
    if (e.type === "step") console.log(`· ${e.message}`);
    if (e.type === "error") console.error(`✗ ${e.message}`);
    if (e.type === "need_token") console.error(`✗ ${e.reason}\n${e.candidates.map((c) => `  ${c.symbol} ${c.name} ${c.address}`).join("\n")}`);
  },
);
if (bundle) {
  console.log(`\n${bundle.tokenName} (${bundle.tokenSymbol}) · posted ${bundle.post.postedAt ?? "unknown (today's data used)"}`);
  for (const r of bundle.results) console.log(`\n[${r.verdict.toUpperCase()}] "${r.claim.quote}"\n  ${r.reason}`);
  console.log(`\n${bundle.counts.true} true, ${bundle.counts.false} false, ${bundle.counts.cant_check} can't check. Saved as ${bundle.id}.`);
}
