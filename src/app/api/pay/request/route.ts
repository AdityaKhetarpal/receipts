// Solana Pay transaction request, for the QR code.
// A plain transfer link lets the wallet drop the memo and the reference, and Phantom treats it as a
// mainnet send, so the page never sees the payment. Here the wallet asks this route for the
// transaction instead: GET gives the label and icon, POST { account } returns the same USDC transfer
// as the in-page button (memo + reference, devnet blockhash), which the wallet signs and sends.

import { PublicKey } from "@solana/web3.js";
import { isSolanaAddress } from "@/lib/run";
import { buildPaymentTx, type PaymentKind } from "@/lib/solana";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "Content-Type, Accept, Accept-Encoding",
};

export function OPTIONS() {
  return new Response(null, { headers: cors });
}

export function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json({ label: "Proof of Post", icon: `${origin}/receipts-icon.png` }, { headers: cors });
}

export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const kind: PaymentKind = q.get("kind") === "watch" ? "watch" : q.get("kind") === "check" ? "check" : "memo";
  const token = q.get("token") ?? "";
  // A memo or watch pays for a token address; a claim check pays for a post's fingerprint.
  const tokenOk = kind === "check" ? /^[0-9a-f]{8,64}$/i.test(token) : isSolanaAddress(token);
  if (!tokenOk) return Response.json({ error: "Invalid token." }, { status: 400, headers: cors });
  let account: PublicKey, reference: PublicKey;
  try {
    const body = (await req.json()) as { account?: string };
    account = new PublicKey(body.account ?? "");
    reference = new PublicKey(q.get("reference") ?? "");
  } catch {
    return Response.json({ error: "Invalid account or reference." }, { status: 400, headers: cors });
  }
  try {
    const { tx } = await buildPaymentTx(account, token, reference, kind);
    const transaction = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    const message = kind === "watch" ? "Memo plus a daily re-check (Solana devnet)" : kind === "check" ? "Check the claims in one post (Solana devnet)" : "One token memo (Solana devnet)";
    return Response.json({ transaction, message }, { headers: cors });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500, headers: cors });
  }
}
