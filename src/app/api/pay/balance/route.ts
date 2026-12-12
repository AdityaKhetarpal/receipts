// GET /api/pay/balance -> { usdc, recipient }: the Proof of Post wallet's devnet USDC balance.

import { payConfig, recipientBalance } from "@/lib/solana";

export async function GET() {
  try {
    return Response.json({ usdc: await recipientBalance(), recipient: payConfig().recipient?.toBase58() ?? null });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
