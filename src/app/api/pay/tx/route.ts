// POST /api/pay/tx { address, account, reference, kind? }
// Builds the same USDC transfer as the Blink (memo + reference included) for the
// in-app "Pay with wallet" button. Returns it unsigned, base64; the wallet signs and sends.

import { PublicKey } from "@solana/web3.js";
import { isSolanaAddress } from "@/lib/run";
import { buildPaymentTx } from "@/lib/solana";

export async function POST(req: Request) {
  const { address, account, reference, kind: k } = (await req.json().catch(() => ({}))) as {
    address?: string; account?: string; reference?: string; kind?: string;
  };
  const kind = k === "watch" ? "watch" : "memo";
  if (!address || !isSolanaAddress(address)) return Response.json({ error: "Invalid Solana token address." }, { status: 400 });
  let payer: PublicKey, ref: PublicKey;
  try {
    payer = new PublicKey(account ?? "");
    ref = new PublicKey(reference ?? "");
  } catch {
    return Response.json({ error: "We couldn't read your wallet address or this payment. Reconnect your wallet and try again." }, { status: 400 });
  }
  try {
    const { tx } = await buildPaymentTx(payer, address, ref, kind);
    const transaction = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    return Response.json({ transaction });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
