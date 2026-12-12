import ReceiptRun from "@/components/ReceiptRun";

const ALL = [
  { message: "Checking the USDC payment on Solana devnet", kind: "step" as const },
  { message: "Payment confirmed for 7GCi…W2hr", kind: "ok" as const },
  { message: "Fetching price, market cap and security flags from CoinGecko", kind: "step" as const },
  { message: "Finding similar tokens in the \"cat\" category", kind: "step" as const },
  { message: "Fetching data for 18 similar tokens", kind: "step" as const },
  { message: "Saved 10 answers from CoinGecko", kind: "step" as const },
  { message: "Calculated 13 figures in code", kind: "step" as const },
  { message: "Writing the memo with Gemini", kind: "step" as const },
  { message: "Checking every figure against its source", kind: "step" as const },
  { message: "Every figure matches its source", kind: "ok" as const },
];

export default function Page() {
  return (
    <main className="p-8 grid sm:grid-cols-3 gap-8 bg-night min-h-screen items-start">
      {[2, 6, 10].map((n) => (
        <div key={n} className="justify-self-center"><ReceiptRun steps={ALL.slice(0, n)} subject="POPCAT" amount="0.1" /></div>
      ))}
    </main>
  );
}
