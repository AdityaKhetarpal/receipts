import type { Metadata } from "next";
import { Sora } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import SmoothScroll from "@/components/SmoothScroll";
import WalletProvider from "@/components/wallet/WalletProvider";
import { SITE_NAME, SITE_URL } from "@/lib/site";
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
  openGraph: { title, description, type: "website", siteName: SITE_NAME },
  twitter: { card: "summary_large_image", title, description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sora.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <SmoothScroll />
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
