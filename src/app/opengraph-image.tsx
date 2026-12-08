import { ImageResponse } from "next/og";

// The link preview for social posts. Text only, drawn with the site colours: no invented figures.
export const alt = "Proof of Post: know a Solana token before you buy it. Every number comes with its source.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// A check mark drawn with borders, so the image needs no extra font for the glyph.
const Check = ({ color, w }: { color: string; w: number }) => (
  <div style={{ width: w, height: w / 2, borderLeft: `3px solid ${color}`, borderBottom: `3px solid ${color}`, transform: "rotate(-45deg) translate(1px, -2px)" }} />
);

const ROWS = ["Who holds it?", "Can more be made?", "Can wallets be frozen?", "Is there enough liquidity?", "How spread out is it?", "Where is the price heading?"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", fontFamily: "sans-serif" }}>
        <div style={{ width: 640, padding: "64px 56px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: "#0f3b2c" }}>
            <div style={{ width: 40, height: 40, borderRadius: 999, background: "#0f3b2c", color: "#c9f0d7", display: "flex", alignItems: "center", justifyContent: "center" }}><Check color="#c9f0d7" w={16} /></div>
            Proof of Post
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 62, fontWeight: 800, color: "#10241b", lineHeight: 1.05, letterSpacing: -1.5 }}>Know a Solana token before you buy it.</div>
            <div style={{ marginTop: 22, fontSize: 32, color: "#52625a" }}>Every number comes with its source.</div>
          </div>
          <div style={{ fontSize: 22, color: "#52625a" }}>Data by CoinGecko API · Paid in USDC on Solana</div>
        </div>
        <div style={{ flex: 1, background: "#0f3b2c", padding: "64px 48px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 }}>
          {ROWS.map((q) => (
            <div key={q} style={{ display: "flex", alignItems: "center", gap: 16, background: "rgba(201,240,215,0.1)", borderRadius: 16, padding: "14px 20px", fontSize: 26, color: "#eaf5ef" }}>
              <div style={{ width: 30, height: 30, borderRadius: 999, background: "#c9f0d7", color: "#0f3b2c", display: "flex", alignItems: "center", justifyContent: "center" }}><Check color="#0f3b2c" w={13} /></div>
              {q}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
