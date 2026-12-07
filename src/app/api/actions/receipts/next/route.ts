// Action chaining: after the wallet signs, the Blink client POSTs the signature here.
// We answer with a final card that links to the memo page for this payment.

import { ACTIONS_CORS_HEADERS, type NextAction, type NextActionPostRequest } from "@solana/actions";


export function OPTIONS() {
  return new Response(null, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const body = (await req.json().catch(() => ({}))) as NextActionPostRequest;
  const sig = body.signature ?? "";

  const next: NextAction = {
    type: "action",
    icon: `${origin}/receipts-icon.png`,
    title: "Payment sent",
    description: "Open your memo. The agent checks your payment on-chain, gathers CoinGecko data, writes the memo and verifies every figure before showing it as verified.",
    label: "Open memo",
    links: {
      actions: [{ type: "external-link", label: "Open memo", href: `/api/actions/receipts/open?sig=${encodeURIComponent(sig)}` }],
    },
  };
  return Response.json(next, { headers: ACTIONS_CORS_HEADERS });
}
