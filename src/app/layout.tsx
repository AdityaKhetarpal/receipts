import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Receipts: Solana token due diligence with receipts",
  description:
    "Pay a little USDC, get a research memo on any Solana token. Every figure is footnoted to the CoinGecko API call it came from and checked by a deterministic verifier.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
