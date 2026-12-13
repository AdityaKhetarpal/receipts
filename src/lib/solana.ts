// Payments on Solana: a small USDC fee unlocks one memo.
// Two ways to pay, one way to check:
//   - Solana Pay transfer request (QR code / wallet link)
//   - Blink (Solana Action) that builds the same transfer
// Both put "receipts:<token mint>" in an SPL Memo, so the payment itself says
// which token was paid for. The server reads the confirmed transaction from
// the chain and checks recipient, mint, amount, memo and age before running.

import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
// Circle's devnet USDC mint (faucet: https://faucet.circle.com).
export const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const USDC_DECIMALS = 6;
const MAX_PAYMENT_AGE_SECONDS = 24 * 60 * 60;

export function payConfig() {
  const mode = (process.env.PAYMENT_MODE ?? "devnet") as "devnet" | "off";
  const recipient = process.env.RECEIPTS_RECIPIENT;
  return {
    mode,
    cluster: "devnet" as const,
    rpcUrl: process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com",
    mint: new PublicKey(process.env.USDC_MINT ?? DEVNET_USDC),
    recipient: recipient ? new PublicKey(recipient) : null,
    priceUsdc: Number(process.env.RECEIPTS_PRICE_USDC ?? "0.5"),
    watchPriceUsdc: Number(process.env.RECEIPTS_WATCH_PRICE_USDC ?? "2"),
    watchDays: Number(process.env.RECEIPTS_WATCH_DAYS ?? "7"),
    checkPriceUsdc: Number(process.env.RECEIPTS_CHECK_PRICE_USDC ?? "0.25"),
  };
}

function requireRecipient() {
  const cfg = payConfig();
  if (!cfg.recipient) throw new Error("RECEIPTS_RECIPIENT is not set. Add the wallet address that receives fees to .env.");
  return { ...cfg, recipient: cfg.recipient };
}

/**
 * What a payment buys: one memo now, a memo now plus a daily re-check for a week,
 * or one "Check a claim" run. For a check, `token` is the post's hash (see claims/post.ts),
 * so the payment on-chain says exactly which post was paid for.
 */
export type PaymentKind = "memo" | "watch" | "check";

export const memoFor = (token: string, kind: PaymentKind = "memo") =>
  kind === "watch" ? `receipts-watch:${token}` : kind === "check" ? `receipts-check:${token}` : `receipts:${token}`;

export const priceFor = (kind: PaymentKind) => {
  const cfg = payConfig();
  return kind === "watch" ? cfg.watchPriceUsdc : kind === "check" ? cfg.checkPriceUsdc : cfg.priceUsdc;
};

/** Solana Pay transfer request URL (solana:...) for the QR code. */
export function transferRequestURL(token: string, reference: PublicKey, kind: PaymentKind = "memo"): string {
  const cfg = requireRecipient();
  const q = new URLSearchParams({
    amount: String(priceFor(kind)),
    "spl-token": cfg.mint.toBase58(),
    reference: reference.toBase58(),
    label: "Proof of Post",
    message: kind === "watch" ? `Memo now plus a daily re-check for ${cfg.watchDays} days` : kind === "check" ? "Check the claims in one post" : "Due-diligence memo for one Solana token",
    memo: memoFor(token, kind),
  });
  return `solana:${cfg.recipient.toBase58()}?${q.toString()}`;
}

/** Solana Pay transaction request link: the wallet fetches the transaction from /api/pay/request. */
export function transactionRequestURL(origin: string, token: string, reference: PublicKey, kind: PaymentKind = "memo"): string {
  const q = new URLSearchParams({ token, reference: reference.toBase58(), kind });
  return `solana:${encodeURIComponent(`${origin}/api/pay/request?${q.toString()}`)}`;
}

export const newReference = () => Keypair.generate().publicKey;

/** Find the first confirmed transaction that includes the reference key (Solana Pay pattern). */
export async function findSignatureByReference(reference: PublicKey): Promise<string | null> {
  const conn = new Connection(payConfig().rpcUrl, "confirmed");
  const sigs = await conn.getSignaturesForAddress(reference, { limit: 1 }, "confirmed");
  return sigs[0] && !sigs[0].err ? sigs[0].signature : null;
}

/** Build the unsigned USDC transfer (Blink, or the in-app wallet button). The wallet signs it. */
export async function buildPaymentTx(
  payer: PublicKey,
  token: string,
  reference: PublicKey = newReference(),
  kind: PaymentKind = "memo",
): Promise<{ tx: Transaction; reference: PublicKey }> {
  const cfg = requireRecipient();
  const conn = new Connection(cfg.rpcUrl, "confirmed");
  const payerAta = getAssociatedTokenAddressSync(cfg.mint, payer);
  const recipientAta = getAssociatedTokenAddressSync(cfg.mint, cfg.recipient);

  const transfer = createTransferCheckedInstruction(
    payerAta, cfg.mint, recipientAta, payer,
    BigInt(Math.round(priceFor(kind) * 10 ** USDC_DECIMALS)), USDC_DECIMALS,
  );
  transfer.keys.push({ pubkey: reference, isSigner: false, isWritable: false });

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(payer, recipientAta, cfg.recipient, cfg.mint),
    new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(memoFor(token, kind), "utf8") }),
    transfer,
  );
  tx.feePayer = payer;
  tx.recentBlockhash = (await conn.getLatestBlockhash("confirmed")).blockhash;
  return { tx, reference };
}

/** USDC balance of the Proof of Post wallet, so the UI can show it go up when a payment lands. */
export async function recipientBalance(): Promise<number> {
  const cfg = requireRecipient();
  const conn = new Connection(cfg.rpcUrl, "confirmed");
  const ata = getAssociatedTokenAddressSync(cfg.mint, cfg.recipient);
  try {
    const b = await conn.getTokenAccountBalance(ata, "confirmed");
    return Number(b.value.uiAmountString ?? 0);
  } catch {
    return 0; // account not created yet
  }
}

export interface PaymentCheck {
  ok: boolean;
  reason?: string;
  token?: string;
  kind?: PaymentKind;
  payer?: string;
  amount?: number;
  blockTime?: number;
}

/** Read a confirmed transaction and decide if it paid for a memo. */
export async function verifyPayment(signature: string): Promise<PaymentCheck> {
  const cfg = requireRecipient();
  const conn = new Connection(cfg.rpcUrl, "confirmed");
  const tx = await conn.getParsedTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  if (!tx) return { ok: false, reason: "Transaction not found or not confirmed yet." };
  if (tx.meta?.err) return { ok: false, reason: "Transaction failed on-chain." };
  if (!tx.blockTime || Date.now() / 1000 - tx.blockTime > MAX_PAYMENT_AGE_SECONDS) {
    return { ok: false, reason: "Payment is older than 24 hours." };
  }

  // Which token was paid for: read our memo.
  let token: string | undefined;
  let kind: PaymentKind = "memo";
  for (const ix of tx.transaction.message.instructions) {
    if (!ix.programId.equals(MEMO_PROGRAM_ID) || !("parsed" in ix) || typeof ix.parsed !== "string") continue;
    if (ix.parsed.startsWith("receipts:")) {
      token = ix.parsed.slice("receipts:".length).trim();
      kind = "memo";
    } else if (ix.parsed.startsWith("receipts-watch:")) {
      token = ix.parsed.slice("receipts-watch:".length).trim();
      kind = "watch";
    } else if (ix.parsed.startsWith("receipts-check:")) {
      token = ix.parsed.slice("receipts-check:".length).trim();
      kind = "check";
    }
  }
  if (!token) return { ok: false, reason: "No Proof of Post memo in this transaction." };

  // How much USDC was sent to the Proof of Post wallet: sum the SPL token transfer
  // instructions (top-level and inner) whose destination is the recipient's USDC
  // account. Reading instructions, not balance changes, also counts a payment
  // that the recipient wallet makes to itself while testing.
  const recipientAta = getAssociatedTokenAddressSync(cfg.mint, cfg.recipient).toBase58();
  const mint = cfg.mint.toBase58();
  const all = [
    ...tx.transaction.message.instructions,
    ...(tx.meta?.innerInstructions ?? []).flatMap((i) => i.instructions),
  ];
  let received = 0;
  for (const ix of all) {
    if (!("parsed" in ix) || (ix.program !== "spl-token" && ix.program !== "spl-token-2022")) continue;
    const { type, info } = ix.parsed as { type: string; info: Record<string, unknown> };
    if (info.destination !== recipientAta) continue;
    if (type === "transferChecked" && info.mint === mint) {
      received += Number((info.tokenAmount as { uiAmountString?: string })?.uiAmountString ?? 0);
    } else if (type === "transfer") {
      // Plain transfer has no mint field; the destination is the recipient's USDC account, which fixes the mint.
      received += Number(info.amount ?? 0) / 10 ** USDC_DECIMALS;
    }
  }
  const price = priceFor(kind);
  if (received + 1e-9 < price) {
    return { ok: false, reason: `Expected ${price} USDC to the Proof of Post wallet, saw ${received}.`, token, kind };
  }

  const payer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey.toBase58();
  return { ok: true, token, kind, payer, amount: received, blockTime: tx.blockTime };
}
