// POST /api/run  { signature }            -> paid run (PAYMENT_MODE=devnet)
// POST /api/run  { address }              -> free run (PAYMENT_MODE=off, for local judging)
// Streams newline-delimited JSON events so the UI can show the agent working.

import type { Changes } from "@/lib/changes";
import { changesSinceLast, loadMemo, loadWatch, saveMemo } from "@/lib/records";
import { runReceipts, isSolanaAddress, type ReceiptBundle, type RunEvent } from "@/lib/run";
import { payConfig, verifyPayment, type PaymentKind } from "@/lib/solana";
import { startWatch } from "@/lib/watch";

export const maxDuration = 300;

// One paid transaction buys one memo (or a memo plus a week of daily re-checks).
// Finished bundles are saved under the payment signature (Vercel Blob, or .data/
// locally), so reopening the receipt link later loads the same memo instead of
// re-running (or re-billing) the agent.
const cache = new Map<string, ReceiptBundle>();

type Extra =
  | { type: "payment"; ok: boolean; token?: string; kind?: PaymentKind; reason?: string; amount?: number; payer?: string; signature?: string; blockTime?: number }
  | { type: "changes"; changes: Changes }
  | { type: "watch"; id: string; endsAt: string; days: number };
const inFlight = new Set<string>();

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { address?: string; signature?: string };
  const cfg = payConfig();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: RunEvent | Extra) =>
        controller.enqueue(new TextEncoder().encode(JSON.stringify(e) + "\n"));
      const fail = (message: string) => {
        send({ type: "error", message });
        controller.close();
      };

      try {
        let address = body.address?.trim() ?? "";
        let payment: ReceiptBundle["payment"] = null;
        let payer: string | null = null;
        let kind: PaymentKind = "memo";

        if (cfg.mode !== "off") {
          const sig = body.signature?.trim();
          if (!sig) return fail("Payment required: pay with Solana Pay or the Blink first.");
          const cached = cache.get(sig) ?? (await loadMemo(sig).catch(() => null));
          if (cached) {
            cache.set(sig, cached);
            send({ type: "step", message: "Loaded the saved memo for this payment" });
            const again = await verifyPayment(sig).catch(() => null);
            send({ type: "payment", ok: true, token: cached.address, kind: again?.kind, signature: sig, amount: again?.amount, payer: again?.payer });
            send({ type: "done", bundle: cached });
            if (again?.payer) {
              const changes = await changesSinceLast(again.payer, sig, cached).catch(() => null);
              if (changes) send({ type: "changes", changes });
            }
            if (again?.kind === "watch") {
              const w = await loadWatch(sig).catch(() => null);
              if (w) send({ type: "watch", id: w.meta.id, endsAt: w.meta.endsAt, days: w.meta.days });
            }
            return controller.close();
          }
          if (inFlight.has(sig)) return fail("This payment is already being processed. Refresh in a minute.");
          send({ type: "step", message: "Checking the USDC payment on Solana devnet" });
          const check = await verifyPayment(sig);
          send({ type: "payment", ok: check.ok, token: check.token, kind: check.kind, reason: check.reason, amount: check.amount, payer: check.payer, signature: sig, blockTime: check.blockTime });
          if (!check.ok) return fail(check.reason ?? "Payment could not be verified.");
          if (check.kind === "check") return fail("This payment was for a claim check, not a memo.");
          if (address && address !== check.token) return fail("This payment was for a different token.");
          address = check.token!;
          payment = { signature: sig, cluster: cfg.cluster };
          payer = check.payer ?? null;
          kind = check.kind ?? "memo";
          inFlight.add(sig);
        }

        if (!isSolanaAddress(address)) return fail("That is not a valid Solana token address.");
        const bundle = await runReceipts(address, send, payment);
        if (payment) {
          const sig = payment.signature;
          cache.set(sig, bundle);
          try {
            await saveMemo(sig, bundle, payer, kind);
            if (payer) {
              const changes = await changesSinceLast(payer, sig, bundle);
              if (changes) send({ type: "changes", changes });
            }
            if (kind === "watch") {
              const w = await startWatch(sig, bundle, payer);
              send({ type: "watch", id: w.id, endsAt: w.endsAt, days: w.days });
            }
          } catch (err) {
            console.error("save failed", err);
            send({ type: "step", message: "Could not save this memo for later; it is still shown below." });
          } finally {
            inFlight.delete(sig);
          }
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
