"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { PayerContext, PRIVY_APP_ID, injectedPayer, type Payer } from "./payer";
import OpenInWallet from "./OpenInWallet";

// Privy's code only loads when an app id is set, so a copy of the site without one stays light.
// It mounts beside the page, never around it, so pages keep rendering on the server.
const PrivyPayer = dynamic(() => import("./PrivyPayer"), { ssr: false });

// Start fetching Privy's code as soon as this module runs, not after the first render.
if (typeof window !== "undefined" && PRIVY_APP_ID) void import("./PrivyPayer");

// A click on Connect while Privy is still loading waits for it (up to 20 s) instead of failing.
const waiting: ((p: Payer) => void)[] = [];
const loadingPayer: Payer = {
  kind: "privy",
  address: null,
  available: () => true,
  connect: () => new Promise<Payer>((resolve, reject) => {
    waiting.push(resolve);
    setTimeout(() => reject(new Error("The wallet picker is taking too long to load. Try again in a moment.")), 20000);
  }).then((p) => p.connect()),
  signAndSend: async () => { throw new Error("No wallet connected."); },
};

export default function WalletProvider({ children }: { children: React.ReactNode }) {
  const [payer, setPayerState] = useState<Payer>(PRIVY_APP_ID ? loadingPayer : injectedPayer);
  const setPayer = useCallback((p: Payer) => {
    setPayerState(p);
    for (const w of waiting.splice(0)) w(p);
  }, []);
  return (
    <PayerContext.Provider value={payer}>
      {children}
      {PRIVY_APP_ID ? <PrivyPayer onPayer={setPayer} /> : null}
      <OpenInWallet />
    </PayerContext.Provider>
  );
}
