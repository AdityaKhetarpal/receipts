// The memo as a one-to-two page PDF: the verdict, the six answers and every figure with its
// source, with a Verified (or Not verified) stamp in the top right corner. Built in the browser.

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
  confidence: string;
  reason: string;
  answers: { question: string; answer: string; source: string }[];
  /** source: short, e.g. "CoinGecko: holders.count" or "Calculated in code". */
  figures: { n: number; label: string; value: string; source: string; ok: boolean }[];
  writer: string;
  payment?: string;
  url: string;
};

// The built-in PDF font only covers Latin-1, so swap the few symbols the site uses.
const latin = (s: string) =>
  s.replace(/→/g, "->").replace(/…/g, "...").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/≈/g, "~").replace(/×/g, "x").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
const utc = (iso: string) => `${iso.replace("T", " ").slice(0, 16)} UTC`;

const INK: [number, number, number] = [20, 20, 20];
const MUTED: [number, number, number] = [107, 95, 87];
const EMBER: [number, number, number] = [232, 54, 31];
const LINE: [number, number, number] = [231, 217, 207];
const OK: [number, number, number] = [31, 138, 76];
const BAD: [number, number, number] = [194, 42, 18];

function stamp(doc: JsPDF, m: PdfMemo, cx: number, cy: number) {
  const c = m.passed ? OK : BAD;
  doc.setDrawColor(...c);
  doc.setTextColor(...c);
  doc.setLineWidth(1.1);
  doc.circle(cx, cy, 19, "S");
  doc.setLineWidth(0.4);
  doc.circle(cx, cy, 16.6, "S");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(m.passed ? 12 : 9.5);
  doc.text(m.passed ? "VERIFIED" : "NOT VERIFIED", cx, cy - 1, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.6);
  doc.text(m.passed ? `${m.total} of ${m.total} figures match` : `${m.failed} of ${m.total} figures fail`, cx, cy + 4.2, { align: "center" });
  doc.text(m.createdAt.slice(0, 10), cx, cy + 8, { align: "center" });
  doc.setFontSize(5.6);
  doc.text("PROOF OF POST", cx, cy - 8.5, { align: "center" });
}

export async function memoPdf(m: PdfMemo): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, H = 297, X = 18, R = W - 18;
  let y = 0;

  const header = () => {
    doc.setFillColor(...EMBER);
    doc.rect(0, 0, W, 3, "F");
  };
  const ensure = (need: number) => {
    if (y + need > H - 22) { doc.addPage(); header(); y = 18; }
  };
  const heading = (t: string) => {
    ensure(14);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...INK);
    doc.text(t, X, y); y += 2.5;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(X, y, R, y); y += 5.5;
  };

  header();
  // Title block, leaving room on the right for the stamp
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...EMBER);
  doc.text("PROOF OF POST  |  TOKEN MEMO", X, 16);
  doc.setFontSize(22); doc.setTextColor(...INK);
  const title = doc.splitTextToSize(latin(`${m.name}${m.symbol ? ` (${m.symbol})` : ""}`), 128) as string[];
  doc.text(title, X, 26);
  y = 26 + (title.length - 1) * 8.5 + 7;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTED);
  doc.text(`Data fetched from CoinGecko and checked ${utc(m.createdAt)}  |  Solana`, X, y); y += 5;
  doc.setFont("courier", "normal"); doc.setFontSize(8.2);
  doc.text(latin(m.address), X, y); y += 10;
  stamp(doc, m, R - 21, 29);

  // Verdict
  heading("Verdict");
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...INK);
  doc.text(latin(m.rating), X, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...MUTED);
  doc.text(latin(`Confidence: ${m.confidence}`), X + 62, y);
  y += 5.5;
  const reason = doc.splitTextToSize(latin(m.reason), R - X) as string[];
  doc.text(reason, X, y); y += reason.length * 4.5 + 6;

  // Six answers
  heading("Six answers");
  for (const a of m.answers) {
    doc.setFontSize(9.5);
    const ans = doc.splitTextToSize(latin(a.answer), 92) as string[];
    const h = Math.max(ans.length * 4.4, 4.4) + 3.2;
    ensure(h);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...INK);
    doc.text(latin(a.question), X, y);
    doc.setFont("helvetica", "normal");
    doc.text(ans, X + 52, y);
    doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(latin(a.source), R, y, { align: "right" });
    y += h;
  }
  y += 4;

  // Every figure and its source
  heading("Every figure and where it came from");
  doc.setFont("helvetica", "bold"); doc.setFontSize(7.8); doc.setTextColor(...MUTED);
  doc.text("#", X, y); doc.text("FIGURE", X + 7, y); doc.text("VALUE", X + 62, y); doc.text("SOURCE", X + 100, y);
  y += 4.5;
  for (const f of m.figures) {
    doc.setFontSize(8.4);
    const lab = doc.splitTextToSize(latin(f.label), 52) as string[];
    doc.setFontSize(7.6);
    const src = doc.splitTextToSize(latin(f.source), R - (X + 100)) as string[];
    const h = Math.max(src.length, lab.length) * 3.6 + 2.8;
    ensure(h);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(X, y - 3.6, R, y - 3.6);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.4); doc.setTextColor(...MUTED);
    doc.text(String(f.n), X, y);
    doc.setTextColor(...INK); doc.text(lab, X + 7, y);
    doc.setFont("helvetica", "bold"); doc.setTextColor(...(f.ok ? INK : BAD));
    doc.text(latin(f.value) + (f.ok ? "" : "  (fails)"), X + 62, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.6); doc.setTextColor(...MUTED);
    doc.text(src, X + 100, y);
    y += h;
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(X, H - 18, R, H - 18);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.4); doc.setTextColor(...MUTED);
    const facts = [`Written by ${m.writer}. Every figure checked by code against CoinGecko's onchain API.`];
    if (m.payment) facts.push(`Paid on Solana devnet, transaction ${m.payment}.`);
    facts.push(`Check it again: ${m.url}   |   Not financial advice.`);
    doc.text(facts.map(latin), X, H - 13.5, { lineHeightFactor: 1.35 });
    doc.text(`${p} / ${pages}`, R, H - 13.5, { align: "right" });
  }
  return doc.output("blob");
}
