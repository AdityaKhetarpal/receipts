// The memo as a clean A4 PDF, built in the browser.
// Page 1: the token, a Verified stamp (top right), the verdict and the six answers.
// Page 2: every figure with its source, as a simple aligned table.
// Everything sits on one grid: 20 mm margins and a 170 mm column.

import type { jsPDF as JsPDF } from "jspdf";

export type PdfMemo = {
  name: string;
  symbol: string;
  address: string;
  createdAt: string;
  passed: boolean;
  total: number;
  failed: number;
  rating: string;
  tone?: "ok" | "warn" | "bad" | "mute";
  confidence: string;
  reason: string;
  answers: { question: string; answer: string; source: string }[];
  /** source: short, e.g. "CoinGecko: holders.count" or "Calculated in code". */
  figures: { n: number; label: string; value: string; source: string; ok: boolean }[];
  writer: string;
  payment?: string;
  url: string;
};

type RGB = [number, number, number];

// The built-in PDF font only covers Latin-1, so swap the few symbols the site uses.
const latin = (s: string) =>
  s.replace(/→/g, "->").replace(/…/g, "...").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/≈/g, "~").replace(/×/g, "x").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}...${a.slice(-6)}` : a);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const INK: RGB = [20, 20, 20];
const MUTED: RGB = [112, 104, 98];
const LINE: RGB = [228, 222, 216];
const SOFT: RGB = [248, 245, 242];
const EMBER: RGB = [232, 54, 31];
const OK: RGB = [24, 128, 70];
const BAD: RGB = [190, 40, 20];
const TONE: Record<string, RGB> = { ok: OK, warn: [196, 112, 0], bad: BAD, mute: MUTED };

// Page geometry (mm)
const W = 210, H = 297, M = 20, R = W - M, CW = W - 2 * M;

function font(doc: JsPDF, size: number, weight: "normal" | "bold" = "normal", color: RGB = INK) {
  doc.setFont("helvetica", weight);
  doc.setFontSize(size);
  doc.setTextColor(...color);
}

/** Wrap text to a width and keep at most `max` lines, ending the last with "...". */
function clamp(doc: JsPDF, text: string, width: number, max: number): string[] {
  const lines = doc.splitTextToSize(latin(text), width) as string[];
  if (lines.length <= max) return lines;
  const out = lines.slice(0, max);
  let last = out[max - 1];
  while (last.length > 1 && doc.getTextWidth(`${last}...`) > width) last = last.slice(0, -1);
  out[max - 1] = `${last.trimEnd()}...`;
  return out;
}

/** Round stamp, top right: "Verified" in green, or "Not verified" in red. */
function stamp(doc: JsPDF, m: PdfMemo, cx: number, cy: number) {
  const c = m.passed ? OK : BAD;
  doc.setDrawColor(...c);
  doc.setLineWidth(0.9);
  doc.circle(cx, cy, 16, "S");
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, 13.8, "S");
  font(doc, 5.4, "bold", c);
  doc.text("PROOF OF POST", cx, cy - 6, { align: "center" });
  font(doc, m.passed ? 10.5 : 8.4, "bold", c);
  doc.text(m.passed ? "VERIFIED" : "NOT VERIFIED", cx, cy + 0.9, { align: "center" });
  font(doc, 5.8, "normal", c);
  doc.text(m.passed ? `${m.total}/${m.total} figures match` : `${m.failed}/${m.total} fail`, cx, cy + 5.6, { align: "center" });
}

function pageChrome(doc: JsPDF, m: PdfMemo, page: number, pages: number) {
  doc.setFillColor(...EMBER);
  doc.rect(0, 0, W, 2.2, "F");
  font(doc, 8.5, "bold");
  doc.text("Proof of Post", M, 12);
  font(doc, 8.5, "normal", MUTED);
  doc.text(`Token memo  |  ${day(m.createdAt)}`, R, 12, { align: "right" });
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  doc.line(M, H - 16, R, H - 16);
  font(doc, 7.5, "normal", MUTED);
  doc.text("Data: CoinGecko onchain API. Not financial advice.", M, H - 11);
  doc.text(`${page} / ${pages}`, R, H - 11, { align: "right" });
}

export async function memoPdf(m: PdfMemo): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  // ---------- Page 1 ----------
  // Title block on the left, stamp on the right, both starting at y = 22.
  font(doc, 24, "bold");
  const title = clamp(doc, m.name, CW - 44, 2);
  doc.text(title, M, 31, { lineHeightFactor: 1.15 });
  let y = 31 + (title.length - 1) * 9.7 + 8;
  font(doc, 10, "normal", MUTED);
  doc.text(`${latin(m.symbol || "Token")}  |  Solana  |  ${short(m.address)}`, M, y);
  stamp(doc, m, R - 16, 38);

  // Verdict panel
  y = Math.max(y + 12, 62);
  const tone = TONE[m.tone ?? "mute"];
  font(doc, 9.5);
  const reason = clamp(doc, m.reason, CW - 78, 2);
  const vh = Math.max(26, 26 + (reason.length - 1) * 4.2);
  doc.setFillColor(...SOFT);
  doc.roundedRect(M, y, CW, vh, 3, 3, "F");
  doc.setFillColor(...tone);
  doc.rect(M, y + 5, 1.4, vh - 10, "F");
  font(doc, 7.2, "bold", MUTED);
  doc.text("VERDICT", M + 8, y + 9, { charSpace: 0.3 });
  doc.text("CONFIDENCE", M + 72, y + 9, { charSpace: 0.3 });
  font(doc, 17, "bold", tone);
  doc.text(latin(m.rating), M + 8, y + 18.5);
  font(doc, 10, "bold", INK);
  doc.text(latin(cap(m.confidence)), M + 72, y + 15);
  font(doc, 9, "normal", MUTED);
  doc.text(reason, M + 72, y + 20, { lineHeightFactor: 1.3 });
  y += vh + 14;

  // Six answers: a 2 x 3 grid of equal cells
  font(doc, 12, "bold");
  doc.text("Six answers", M, y);
  y += 5;
  const gap = 6, cw = (CW - gap) / 2, ch = 25;
  m.answers.slice(0, 6).forEach((a, i) => {
    const cx = M + (i % 2) * (cw + gap);
    const cy = y + Math.floor(i / 2) * (ch + gap);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, cy, cw, ch, 2.5, 2.5, "S");
    font(doc, 8.2, "normal", MUTED);
    doc.text(clamp(doc, a.question, cw - 12, 1), cx + 6, cy + 8.5);
    font(doc, 11, "bold", INK);
    doc.text(clamp(doc, a.answer, cw - 12, 2), cx + 6, cy + 16, { lineHeightFactor: 1.3 });
  });
  y += 3 * ch + 2 * gap + 12;

  // One plain sentence on how it was checked
  font(doc, 9, "normal", MUTED);
  const how = doc.splitTextToSize(latin(
    m.passed
      ? `All ${m.total} figures were matched by code to saved CoinGecko responses, or calculated from them. The full list is on the next page.`
      : `${m.failed} of ${m.total} figures did not match their saved CoinGecko source. Do not rely on this memo. The full list is on the next page.`,
  ), CW) as string[];
  doc.text(how, M, y, { lineHeightFactor: 1.45 });
  y += how.length * 4.7 + 2;
  font(doc, 9, "normal", INK);
  doc.text(latin(`Check it again: ${m.url}`), M, y);

  // Provenance, small, at the foot of page 1
  font(doc, 7.8, "normal", MUTED);
  const facts = [`Written by ${m.writer}. Numbers checked by code, not by the writer.`];
  if (m.payment) facts.push(`Paid on Solana devnet. Transaction ${short(m.payment)}.`);
  facts.push(`Token address ${m.address}`);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  const fy = H - 24 - facts.length * 4.2;
  doc.line(M, fy - 5, R, fy - 5);
  doc.text(facts.map(latin), M, fy, { lineHeightFactor: 1.55 });

  // ---------- Page 2+: every figure ----------
  doc.addPage();
  y = 31;
  font(doc, 16, "bold");
  doc.text("Every figure and its source", M, y);
  font(doc, 9, "normal", m.passed ? OK : BAD);
  doc.text(`${m.total - m.failed} of ${m.total} match`, R, y, { align: "right" });
  y += 8;

  // Columns: # | Figure | Value (right-aligned) | Source | check
  const cNum = M + 3, cFig = M + 11, cVal = M + 100, cSrc = M + 107, cChk = R - 3;
  const figW = 60, srcW = cChk - 6 - cSrc;
  const headRow = () => {
    doc.setFillColor(...SOFT);
    doc.rect(M, y, CW, 8, "F");
    font(doc, 7, "bold", MUTED);
    doc.text("#", cNum, y + 5.2);
    doc.text("FIGURE", cFig, y + 5.2, { charSpace: 0.25 });
    doc.text("VALUE", cVal, y + 5.2, { align: "right" });
    doc.text("SOURCE", cSrc, y + 5.2, { charSpace: 0.25 });
    y += 8;
  };
  headRow();
  for (const f of m.figures) {
    font(doc, 9);
    const lab = clamp(doc, f.label, figW, 2);
    font(doc, 8);
    const src = clamp(doc, f.source, srcW, 2);
    const rows = Math.max(lab.length, src.length);
    const rh = 5 + rows * 4.3 + 1.5;
    if (y + rh > H - 24) { doc.addPage(); y = 31; headRow(); }
    const base = y + 6.3;
    font(doc, 8.5, "normal", MUTED);
    doc.text(String(f.n), cNum, base);
    font(doc, 9, "normal", INK);
    doc.text(lab, cFig, base, { lineHeightFactor: 1.35 });
    font(doc, 9, "bold", f.ok ? INK : BAD);
    doc.text(latin(f.value), cVal, base, { align: "right" });
    font(doc, 8, "normal", MUTED);
    doc.text(src, cSrc, base, { lineHeightFactor: 1.5 });
    // A drawn tick or cross, so it never depends on the font
    const c = f.ok ? OK : BAD;
    doc.setDrawColor(...c);
    doc.setLineWidth(0.5);
    if (f.ok) { doc.line(cChk - 2.4, base - 1.5, cChk - 1.3, base - 0.3); doc.line(cChk - 1.3, base - 0.3, cChk + 0.8, base - 2.9); }
    else { doc.line(cChk - 2, base - 2.7, cChk, base - 0.7); doc.line(cChk, base - 2.7, cChk - 2, base - 0.7); }
    y += rh;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y, R, y);
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { doc.setPage(p); pageChrome(doc, m, p, pages); }
  return doc.output("blob");
}
