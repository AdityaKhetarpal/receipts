// POST /api/check { text, url?, postedAt?, token?, signature? }
// GET  /api/check?text=...&url=...&postedAt=...&token=...&signature=...  (same thing, for curl and scripts)
// Runs "Check a claim" and streams newline-delimited JSON events.
// With PAYMENT_MODE=devnet a confirmed USDC payment whose memo names this post's hash is required;
// the result is saved under the payment signature, so the same payment never runs (or bills) twice.

import { postHash } from "@/lib/claims/post";
import { loadCheck, runCheck, type CheckEvent, type CheckInput } from "@/lib/claims/run";
import { payConfig, verifyPayment } from "@/lib/solana";

export const maxDuration = 120;

const inFlight = new Set<string>();

type Body = CheckInput & { signature?: string };

export async function POST(req: Request) {
  return check((await req.json().catch(() => ({}))) as Body);
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const get = (k: string) => q.get(k) ?? undefined;
  return check({ text: q.get("text") ?? "", url: get("url"), postedAt: get("postedAt"), token: get("token"), signature: get("signature") });
}

function check(body: Body) {
  const cfg = payConfig();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: CheckEvent | { type: "payment"; ok: boolean; reason?: string; amount?: number; payer?: string; signature?: string }) =>
        controller.enqueue(new TextEncoder().encode(JSON.stringify(e) + "\n"));
      const fail = (message: string) => {
        send({ type: "error", message });
        controller.close();
      };
      const sig = body.signature?.trim();
      try {
        let payment: { signature: string; cluster: string } | null = null;
        if (cfg.mode !== "off") {
          if (!sig) return fail("Payment required: pay for this check first.");
          const saved = await loadCheck(sig).catch(() => null);
          if (saved) {
            send({ type: "step", message: "Loaded the saved result for this payment" });
            send({ type: "done", bundle: saved });
            return controller.close();
          }
          if (inFlight.has(sig)) return fail("This payment is already being processed. Refresh in a minute.");
          send({ type: "step", message: "Checking the USDC payment on Solana devnet" });
          const check = await verifyPayment(sig);
          send({ type: "payment", ok: check.ok, reason: check.reason, amount: check.amount, payer: check.payer, signature: sig });
          if (!check.ok) return fail(check.reason ?? "Payment could not be verified.");
          if (check.kind !== "check") return fail("This payment was for a memo, not a claim check.");
          if (check.token !== postHash(body.text ?? "")) return fail("This payment was for a different post. Paste the same text you paid for.");
          payment = { signature: sig, cluster: cfg.cluster };
          inFlight.add(sig);
        }
        await runCheck(body, send, { id: payment?.signature, payment });
        controller.close();
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      } finally {
        if (sig) inFlight.delete(sig);
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
