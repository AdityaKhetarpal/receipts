// The Blink: a Solana Action that lets anyone buy a Receipts memo from X,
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
  const { priceUsdc, watchPriceUsdc, watchDays } = payConfig();
  const href = (kind: string) => preset && isSolanaAddress(preset)
    ? `/api/actions/receipts?token=${preset}&kind=${kind}`
    : `/api/actions/receipts?token={token}&kind=${kind}`;
  const tokenParam = preset ? {} : {
    parameters: [{
      type: "text" as const,
      name: "token",
      label: "Solana token mint address",
      required: true,
      pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$",
      patternDescription: "A base58 Solana mint address",
    }],
  };

  const body: ActionGetResponse = {
    type: "action",
    icon: `${origin}/receipts-icon.png`,
    title: "Receipts: token due diligence",
    description: `Pay ${priceUsdc} USDC (devnet) for a research memo on any Solana token, or ${watchPriceUsdc} USDC to also have the agent re-check it every day for ${watchDays} days. Every figure is footnoted to the CoinGecko API call it came from and checked by a deterministic verifier.`,
    label: `Get memo (${priceUsdc} USDC)`,
    links: {
      actions: [
        { type: "transaction", label: `Get memo (${priceUsdc} USDC)`, href: href("memo"), ...tokenParam },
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
    const { tx } = await buildPaymentTx(account, token, undefined, kind);
    const payload = await createPostResponse({
      fields: {
        type: "transaction",
        transaction: tx,
        message: "Payment sent. Your memo is being prepared.",
        links: { next: { type: "post", href: `/api/actions/receipts/next?token=${token}` } },
      },
    });
    return Response.json(payload, { headers });
  } catch (err) {
    return Response.json({ message: err instanceof Error ? err.message : String(err) }, { status: 500, headers });
  }
}
