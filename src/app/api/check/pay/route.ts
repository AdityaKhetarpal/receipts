// POST /api/check/pay { text, account? }
//   with account -> an unsigned USDC transfer (base64) for the browser wallet to sign
//   without      -> a Solana Pay transfer request URL (QR code) + reference to poll via GET /api/pay
// The SPL memo is "receipts-check:<post hash>", so the payment names the post it paid for.

import { PublicKey } from "@solana/web3.js";
import { postHash } from "@/lib/claims/post";
import { MAX_POST_CHARS } from "@/lib/claims/run";
import { buildPaymentTx, newReference, payConfig, priceFor, transactionRequestURL } from "@/lib/solana";

export async function POST(req: Request) {
  const { text, account } = (await req.json().catch(() => ({}))) as { text?: string; account?: string };
  if (!text?.trim() || text.length > MAX_POST_CHARS) return Response.json({ error: "Paste the post's text first." }, { status: 400 });
  if (payConfig().mode === "off") return Response.json({ error: "Payments are off on this server; checks are free." }, { status: 400 });
  const hash = postHash(text);
  const reference = newReference();
  try {
    if (account) {
      let payer: PublicKey;
      try {
        payer = new PublicKey(account);
      } catch {
        return Response.json({ error: "We couldn't read your wallet address. Reconnect your wallet and try again." }, { status: 400 });
      }
      const { tx } = await buildPaymentTx(payer, hash, reference, "check");
      return Response.json({
        transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
        reference: reference.toBase58(),
        amount: priceFor("check"),
      });
    }
    return Response.json({ url: transactionRequestURL(new URL(req.url).origin, hash, reference, "check"), reference: reference.toBase58(), amount: priceFor("check") });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
