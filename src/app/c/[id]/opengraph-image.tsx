import { ImageResponse } from "next/og";
import { loadCheck } from "@/lib/claims/run";
import { APERTURE_DATA_URL } from "@/components/brandSvg";

// The share card for a checked post: the real counts and the first claims with their verdicts.
export const alt = "A post about a Solana token, each claim checked against CoinGecko data";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COLORS = { true: ["#def5e6", "#0b6b34", "True"], false: ["#fde7e5", "#b42318", "False"], cant_check: ["#ede6de", "#5c524b", "Can't check"] } as const;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadCheck(id).catch(() => null);
  const rows = b ? b.results.slice(0, 5) : [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f5f1ec", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: "#b3260f" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={APERTURE_DATA_URL} width={46} height={46} alt="" />
            Proof of Post · Check a claim
          </div>
          {b && <div style={{ fontSize: 26, color: "#5c524b" }}>{b.tokenSymbol ?? ""}{b.post.postedAt ? ` · data from ${b.post.postedAt.slice(0, 10)}` : ""}</div>}
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 30 }}>
          {b && (["true", "false", "cant_check"] as const).map((k) => (
            <div key={k} style={{ display: "flex", background: COLORS[k][0], color: COLORS[k][1], borderRadius: 999, padding: "10px 24px", fontSize: 30, fontWeight: 700 }}>
              {b.counts[k]} {COLORS[k][2].toLowerCase()}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 30 }}>
          {rows.map((r) => (
            <div key={r.claim.id} style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 28, color: "#141414" }}>
              <div style={{ display: "flex", width: 170, justifyContent: "center", background: COLORS[r.verdict][0], color: COLORS[r.verdict][1], borderRadius: 999, padding: "6px 0", fontSize: 22, fontWeight: 700 }}>{COLORS[r.verdict][2]}</div>
              <div style={{ display: "flex" }}>“{r.claim.quote.slice(0, 60)}”</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: "auto", fontSize: 22, color: "#5c524b", display: "flex" }}>Data by CoinGecko API · Every verdict decided by code, with its source</div>
      </div>
    ),
    size,
  );
}
