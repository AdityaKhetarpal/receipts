"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { PayerContext, PRIVY_APP_ID, injectedPayer, type Payer } from "./payer";
import OpenInWallet from "./OpenInWallet";

// Privy's code only loads when an app id is set, so a copy of the site without one stays light.
// It mounts beside the page, never around it, so pages keep rendering on the server.
const PrivyPayer = dynamic(() => import("./PrivyPayer"), { ssr: false });

const loadingPayer: Payer = {
  kind: "privy",
  address: null,
  available: () => true,
  connect: async () => { throw new Error("The wallet picker is still loading. Try again in a moment."); },
  signAndSend: async () => { throw new Error("No wallet connected."); },
};

export default function WalletProvider({ children }: { children: React.ReactNode }) {
  const [payer, setPayer] = useState<Payer>(PRIVY_APP_ID ? loadingPayer : injectedPayer);
  return (
    <PayerContext.Provider value={payer}>
      {children}
      {PRIVY_APP_ID ? <PrivyPayer onPayer={setPayer} /> : null}
      <OpenInWallet />
    </PayerContext.Provider>
  );
}
