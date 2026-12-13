// POST /api/pay { address, kind? } -> Solana Pay transfer request URL + reference key
// GET  /api/pay?reference=... -> the payment's signature once it lands on-chain

import { PublicKey } from "@solana/web3.js";
import { isSolanaAddress } from "@/lib/run";
import { findSignatureByReference, newReference, payConfig, priceFor, transactionRequestURL } from "@/lib/solana";


export async function POST(req: Request) {
  const { address, kind: k } = (await req.json().catch(() => ({}))) as { address?: string; kind?: string };
  const kind = k === "watch" ? "watch" : "memo";
  if (!address || !isSolanaAddress(address)) return Response.json({ error: "Invalid Solana token address." }, { status: 400 });
  try {
    const reference = newReference();
    const cfg = payConfig();
    return Response.json({
      // A transaction request, so the wallet signs our transfer with its memo and reference intact.
      url: transactionRequestURL(new URL(req.url).origin, address, reference, kind),
      reference: reference.toBase58(),
      kind,
      amount: priceFor(kind),
      mint: cfg.mint.toBase58(),
      cluster: cfg.cluster,
    });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const ref = new URL(req.url).searchParams.get("reference") ?? "";
  let reference: PublicKey;
  try {
    reference = new PublicKey(ref);
  } catch {
    return Response.json({ error: "Invalid reference." }, { status: 400 });
  }
  try {
    return Response.json({ signature: await findSignatureByReference(reference) });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
