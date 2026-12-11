"use client";

// Privy set up for Solana devnet. Visitors pick any Solana wallet (extension, mobile or email),
// and the pay buttons sign through it. Loaded only when NEXT_PUBLIC_PRIVY_APP_ID is set.

import { memo, useEffect, useMemo, useRef } from "react";
import bs58 from "bs58";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { toSolanaWalletConnectors, useSignAndSendTransaction, useWallets } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import { PRIVY_APP_ID, type Payer } from "./payer";

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
const WS = RPC.replace(/^http/, "ws");

function Bridge({ onPayer }: { onPayer: (p: Payer) => void }) {
  const { ready, authenticated, login, logout, connectWallet } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const latest = useRef(wallets);
  useEffect(() => { latest.current = wallets; }, [wallets]);
  const first = () => latest.current[0];

  const payer = useMemo<Payer>(() => ({
    kind: "privy",
    address: wallets[0]?.address ?? null,
    disconnect: () => { void logout(); },
    available: () => true,
    connect: async () => {
      const already = first();
      if (already) return already.address;
      if (!ready) throw new Error("The wallet picker is still loading. Try again in a moment.");
      if (authenticated) connectWallet({ walletChainType: "solana-only" }); else login();
      // Wait for the visitor to pick a wallet (or close the picker).
      for (let i = 0; i < 240; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const picked = first();
        if (picked) return picked.address;
      }
      throw new Error("No wallet was connected (cancelled).");
    },
    signAndSend: async (tx) => {
      const wallet = first();
      if (!wallet) throw new Error("No wallet connected.");
      const { signature } = await signAndSendTransaction({ transaction: tx, wallet, chain: "solana:devnet" });
      return bs58.encode(signature);
    },
  }), [wallets, ready, authenticated, login, logout, connectWallet, signAndSendTransaction]);

  useEffect(() => { onPayer(payer); }, [payer, onPayer]);
  return null;
}

// Built once. A new config object on every render makes Privy start over, which changed the
// wallet hooks, which re-rendered this component: an endless loop that crashed the page.
const CONFIG: React.ComponentProps<typeof PrivyProvider>["config"] = {
  appearance: { theme: "light", accentColor: "#e8361f", walletChainType: "solana-only", walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack", "jupiter", "wallet_connect"], showWalletLoginFirst: true, landingHeader: "Pay from any Solana wallet" },
  loginMethods: ["wallet", "email"],
  embeddedWallets: { solana: { createOnLogin: "users-without-wallets" } },
  externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
  solana: { rpcs: { "solana:devnet": { rpc: createSolanaRpc(RPC), rpcSubscriptions: createSolanaRpcSubscriptions(WS), blockExplorerUrl: "https://explorer.solana.com/?cluster=devnet" } } },
};

/** Mounted beside the page (not around it), so every page still renders on the server. */
export default memo(function PrivyPayer({ onPayer }: { onPayer: (p: Payer) => void }) {
  return (
    <PrivyProvider appId={PRIVY_APP_ID} config={CONFIG}>
      <Bridge onPayer={onPayer} />
    </PrivyProvider>
  );
});
