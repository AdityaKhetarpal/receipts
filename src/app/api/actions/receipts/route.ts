// The Blink: a Solana Action that lets anyone buy a Proof of Post memo from X,
// a wallet, or any Blink client. GET describes it, POST builds the USDC transfer.

import { ACTIONS_CORS_HEADERS, BLOCKCHAIN_IDS, createPostResponse, type ActionGetResponse, type ActionPostRequest } from "@solana/actions";
import { PublicKey } from "@solana/web3.js";
import { isSolanaAddress } from "@/lib/run";
import { buildPaymentTx, payConfig } from "@/lib/solana";


const headers = { ...ACTIONS_CORS_HEADERS, "x-blockchain-ids": BLOCKCHAIN_IDS.devnet, "x-action-version": "2.4" };

export function OPTIONS() {
  return new Response(null, { headers });
}

export function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const preset = new URL(req.url).searchParams.get("token") ?? "";
  // A Blink opened from the page carries the page's payment reference, so the page can see the payment land.
  const ref = new URL(req.url).searchParams.get("reference") ?? "";
  const refQ = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ref) ? `&reference=${ref}` : "";
  const { priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  const href = (kind: string) => preset && isSolanaAddress(preset)
    ? `/api/actions/receipts?token=${preset}&kind=${kind}${refQ}`
    : `/api/actions/receipts?token={token}&kind=${kind}`;
  const tokenParam = preset ? {} : {
    parameters: [{
      type: "text" as const,
      name: "token",
      label: "Token address",
      required: true,
      pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$",
      patternDescription: "A Solana token address: 32 to 44 letters and numbers",
    }],
  };

  const body: ActionGetResponse = {
    type: "action",
    icon: `${origin}/receipts-icon.png`,
    title: "Proof of Post: check any Solana token",
    description: `Pay ${priceUsdc} USDC (devnet) and get a short memo on any Solana token, or ${watchPriceUsdc} USDC to also have the agent re-check it every day for ${watchDays} days. Every number is checked against live CoinGecko data before you see it.`,
    label: `Get the memo (${priceUsdc} USDC)`,
    links: {
      actions: [
        { type: "transaction", label: `Get the memo (${priceUsdc} USDC)`, href: href("memo"), ...tokenParam },
        { type: "transaction", label: `Watch ${watchDays} days (${watchPriceUsdc} USDC)`, href: href("watch"), ...tokenParam },
      ],
    },
  };
  return Response.json(body, { headers });
}

export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = q.get("token") ?? "";
  const kind = q.get("kind") === "watch" ? "watch" : "memo";
  if (!isSolanaAddress(token)) return Response.json({ message: "Invalid token address." }, { status: 400, headers });

  let account: PublicKey;
  try {
    const body = (await req.json()) as ActionPostRequest;
    account = new PublicKey(body.account);
  } catch {
    return Response.json({ message: "Invalid account." }, { status: 400, headers });
  }

  try {
    let reference: PublicKey | undefined;
    try { reference = q.get("reference") ? new PublicKey(q.get("reference")!) : undefined; } catch { reference = undefined; }
    const { tx } = await buildPaymentTx(account, token, reference, kind);
    const payload = await createPostResponse({
      fields: {
        type: "transaction",
        transaction: tx,
        message: "Payment sent. Writing your memo…",
        links: { next: { type: "post", href: `/api/actions/receipts/next?token=${token}` } },
      },
    });
    return Response.json(payload, { headers });
  } catch (err) {
    return Response.json({ message: err instanceof Error ? err.message : String(err) }, { status: 500, headers });
  }
}
