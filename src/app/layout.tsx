import type { Metadata } from "next";
import { Sora } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import { preconnect } from "react-dom";
import WalletProvider from "@/components/wallet/WalletProvider";
import { OG_IMAGES, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });


const title = "Proof of Post: Solana token memos with every number checked";
const description =
  "Paste a Solana token, pay 0.5 USDC on devnet, and get a short memo built from live CoinGecko data. Every figure is checked against its source.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: `%s · ${SITE_NAME}` },
  description,
  applicationName: SITE_NAME,
  openGraph: { title, description, type: "website", siteName: SITE_NAME, images: OG_IMAGES },
  twitter: { card: "summary_large_image", title, description, images: OG_IMAGES },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Open the connections the wallet picker needs before anyone presses Connect.
  preconnect("https://auth.privy.io", { crossOrigin: "anonymous" });
  preconnect("https://explorer-api.walletconnect.com", { crossOrigin: "anonymous" });
  preconnect(process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com", { crossOrigin: "anonymous" });
  return (
    <html lang="en" className={`${sora.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
