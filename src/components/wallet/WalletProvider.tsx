"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { PayerContext, PRIVY_APP_ID, injectedPayer, type Payer } from "./payer";
import OpenInWallet from "./OpenInWallet";

// Privy's code only loads when an app id is set, so a copy of the site without one stays light.
// It mounts beside the page, never around it, so pages keep rendering on the server.
const PrivyPayer = dynamic(() => import("./PrivyPayer"), { ssr: false });

// Privy (and the WalletConnect code it brings) is heavy and calls several third-party hosts
// as soon as it starts. Browsers that block those hosts, like Brave, then crawl. So it is
// loaded only when someone first asks for a wallet: a click on Connect or Pay.
let wantPrivy = false;
const wantListeners = new Set<() => void>();
function startPrivy() {
  if (wantPrivy) return;
  wantPrivy = true;
  for (const l of wantListeners) l();
}

// A click on Connect while Privy is still loading waits for it (up to 20 s) instead of failing.
const waiting: ((p: Payer) => void)[] = [];
const loadingPayer: Payer = {
  kind: "privy",
  address: null,
  available: () => true,
  connect: () => new Promise<Payer>((resolve, reject) => {
    waiting.push(resolve);
    startPrivy();
    setTimeout(() => reject(new Error("The wallet picker is taking too long to load. Try again in a moment.")), 20000);
  }).then((p) => p.connect()),
  signAndSend: async () => { throw new Error("No wallet connected."); },
};

export default function WalletProvider({ children }: { children: React.ReactNode }) {
  const [payer, setPayerState] = useState<Payer>(PRIVY_APP_ID ? loadingPayer : injectedPayer);
  const [privyOn, setPrivyOn] = useState(wantPrivy);
  useEffect(() => {
    const on = () => setPrivyOn(true);
    wantListeners.add(on);
    if (wantPrivy) on();
    return () => { wantListeners.delete(on); };
  }, []);
  const setPayer = useCallback((p: Payer) => {
    setPayerState(p);
    for (const w of waiting.splice(0)) w(p);
  }, []);
  return (
    <PayerContext.Provider value={payer}>
      {children}
      {PRIVY_APP_ID && privyOn ? <PrivyPayer onPayer={setPayer} /> : null}
      <OpenInWallet />
    </PayerContext.Provider>
  );
}
