"use client";

import dynamic from "next/dynamic";
import { PRIVY_APP_ID } from "./payer";

// Privy's code only loads when an app id is set, so a copy of the site without one stays light.
const PrivyPayer = dynamic(() => import("./PrivyPayer"), { ssr: false });

export default function WalletProvider({ children }: { children: React.ReactNode }) {
  return PRIVY_APP_ID ? <PrivyPayer>{children}</PrivyPayer> : <>{children}</>;
}
