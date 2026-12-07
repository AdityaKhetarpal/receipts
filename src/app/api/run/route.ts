// POST /api/run  { signature }            -> paid run (PAYMENT_MODE=devnet)
// POST /api/run  { address }              -> free run (PAYMENT_MODE=off, for local judging)
// Streams newline-delimited JSON events so the UI can show the agent working.

import { runReceipts, isSolanaAddress, type ReceiptBundle, type RunEvent } from "@/lib/run";
import { payConfig, verifyPayment } from "@/lib/solana";

export const maxDuration = 300;

// One paid transaction buys one memo. Finished bundles are cached per signature
// so reopening the receipt link does not re-run (or re-bill) the agent.
const cache = new Map<string, ReceiptBundle>();
const inFlight = new Set<string>();

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { address?: string; signature?: string };
  const cfg = payConfig();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: RunEvent | { type: "payment"; ok: boolean; token?: string; reason?: string; amount?: number; payer?: string; signature?: string; blockTime?: number }) =>
        controller.enqueue(new TextEncoder().encode(JSON.stringify(e) + "\n"));
      const fail = (message: string) => {
        send({ type: "error", message });
        controller.close();
      };

      try {
        let address = body.address?.trim() ?? "";
        let payment: ReceiptBundle["payment"] = null;

        if (cfg.mode !== "off") {
          const sig = body.signature?.trim();
          if (!sig) return fail("Payment required: pay with Solana Pay or the Blink first.");
          const cached = cache.get(sig);
          if (cached) {
            send({ type: "step", message: "Loaded the receipt for this payment" });
            const again = await verifyPayment(sig).catch(() => null);
            send({ type: "payment", ok: true, token: cached.address, signature: sig, amount: again?.amount, payer: again?.payer });
            send({ type: "done", bundle: cached });
            return controller.close();
          }
          if (inFlight.has(sig)) return fail("This payment is already being processed. Refresh in a minute.");
          send({ type: "step", message: "Checking the USDC payment on Solana devnet" });
          const check = await verifyPayment(sig);
          send({ type: "payment", ok: check.ok, token: check.token, reason: check.reason, amount: check.amount, payer: check.payer, signature: sig, blockTime: check.blockTime });
          if (!check.ok) return fail(check.reason ?? "Payment could not be verified.");
          if (address && address !== check.token) return fail("This payment was for a different token.");
          address = check.token!;
          payment = { signature: sig, cluster: cfg.cluster };
          inFlight.add(sig);
        }

        if (!isSolanaAddress(address)) return fail("That is not a valid Solana token address.");
        const bundle = await runReceipts(address, send, payment);
        if (payment) {
          cache.set(payment.signature, bundle);
          inFlight.delete(payment.signature);
        }
        controller.close();
      } catch (err) {
        if (body.signature) inFlight.delete(body.signature);
        fail(err instanceof Error ? err.message : String(err));
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
