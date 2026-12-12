// One way for the pay buttons to reach a Solana wallet, whichever kind the visitor has.
// With a Privy app id set (NEXT_PUBLIC_PRIVY_APP_ID), Privy opens any Solana wallet: browser
// extensions (Phantom, Solflare, Backpack and others), mobile wallets, or an email wallet.
// Without it, the site falls back to the wallet the browser injects, as before.
"use client";

import { createContext, useContext } from "react";

export type Payer = {
  /** "privy" when Privy is set up, otherwise "injected". */
  kind: "privy" | "injected";
  /** True when there's a way to pay from this page (Privy, or an injected wallet). */
  available: () => boolean;
  /** Opens the wallet picker if needed and returns the paying account's address. */
  connect: () => Promise<string>;
  /** Signs and sends a serialized transaction on devnet and returns its signature (base58). */
  signAndSend: (tx: Uint8Array) => Promise<string>;
  /** The connected account, when Privy has one (shown in the navbar). */
  address: string | null;
  /** Disconnects the Privy session. */
  disconnect?: () => void;
};

// Injected wallet (Phantom, Solflare, Backpack all expose this shape).
type InjectedWallet = {
  connect: () => Promise<{ publicKey: { toBase58: () => string } }>;
  signAndSendTransaction: (tx: unknown) => Promise<{ signature: string }>;
};
export function injectedWallet(): InjectedWallet | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { phantom?: { solana?: InjectedWallet }; solana?: InjectedWallet };
  return w.phantom?.solana ?? w.solana ?? null;
}

export const injectedPayer: Payer = {
  kind: "injected",
  address: null,
  available: () => !!injectedWallet(),
  connect: async () => {
    const w = injectedWallet();
    if (!w) throw new Error("No browser wallet found.");
    return (await w.connect()).publicKey.toBase58();
  },
  signAndSend: async (bytes) => {
    const w = injectedWallet();
    if (!w) throw new Error("No browser wallet found.");
    const { Transaction } = await import("@solana/web3.js");
    return (await w.signAndSendTransaction(Transaction.from(bytes))).signature;
  },
};

export const PayerContext = createContext<Payer>(injectedPayer);
export const usePayer = () => useContext(PayerContext);

/** The transaction the server builds comes base64-encoded. */
export const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";
