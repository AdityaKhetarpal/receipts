// The memo as a one-page A4 PDF, built in the browser.
// Token and a Verified stamp (top right), the verdict, the six answers, and a link to
// re-check it. Every figure with its source stays online, one tap away.
// Everything sits on one grid: 20 mm margins and a 170 mm column.

import type { jsPDF as JsPDF } from "jspdf";
import { APERTURE_PNG } from "./brand-png";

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
  doc.circle(cx, cy, 17, "S");
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, 14.6, "S");
  font(doc, 5.6, "bold", c);
  doc.text("PROOF OF POST", cx, cy - 6.4, { align: "center", charSpace: 0.2 });
  font(doc, m.passed ? 11 : 8.6, "bold", c);
  doc.text(m.passed ? "VERIFIED" : "NOT VERIFIED", cx, cy + 1, { align: "center" });
  font(doc, 6, "normal", c);
  doc.text(m.passed ? `${m.total}/${m.total} figures match` : `${m.failed} of ${m.total} fail`, cx, cy + 6, { align: "center" });
}

export async function memoPdf(m: PdfMemo): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const tone = TONE[m.tone ?? "mute"];

  // Brand bar and name
  doc.setFillColor(...EMBER);
  doc.rect(0, 0, W, 2.2, "F");
  doc.addImage(APERTURE_PNG, "PNG", M, 11.3, 6, 6);
  font(doc, 9, "bold", EMBER);
  doc.text("PROOF OF POST", M + 8, 16, { charSpace: 0.4 });

  // Token, left; stamp, right
  stamp(doc, m, R - 17, 32);
  font(doc, 26, "bold");
  const title = clamp(doc, m.name, CW - 46, 2);
  doc.text(title, M, 33, { lineHeightFactor: 1.12 });
  let y = 33 + (title.length - 1) * 10.3 + 8;
  font(doc, 10, "normal", MUTED);
  doc.text(`${latin(m.symbol || "Token")}  ·  Solana  ·  ${short(m.address)}  ·  ${day(m.createdAt)}`, M, y);

  // Verdict and confidence, one band
  y = Math.max(y + 12, 64);
  doc.setFillColor(...SOFT);
  doc.roundedRect(M, y, CW, 24, 3, 3, "F");
  doc.setFillColor(...tone);
  doc.rect(M, y + 5, 1.4, 14, "F");
  font(doc, 7, "bold", MUTED);
  doc.text("VERDICT", M + 8, y + 8.5, { charSpace: 0.3 });
  doc.text("CONFIDENCE", M + CW / 2 + 4, y + 8.5, { charSpace: 0.3 });
  font(doc, 16, "bold", tone);
  doc.text(clamp(doc, m.rating, CW / 2 - 12, 1), M + 8, y + 17.5);
  font(doc, 16, "bold", INK);
  doc.text(latin(cap(m.confidence)), M + CW / 2 + 4, y + 17.5);
  y += 24 + 14;

  // Six answers: a 2 x 3 grid of equal cards
  font(doc, 12, "bold");
  doc.text("Six answers", M, y);
  y += 5;
  const gap = 6, cw = (CW - gap) / 2, ch = 33;
  m.answers.slice(0, 6).forEach((a, i) => {
    const cx = M + (i % 2) * (cw + gap);
    const cy = y + Math.floor(i / 2) * (ch + gap);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, cy, cw, ch, 2.5, 2.5, "S");
    font(doc, 8.2, "normal", MUTED);
    doc.text(clamp(doc, a.question, cw - 12, 1), cx + 6, cy + 8.5);
    font(doc, 12, "bold", INK);
    doc.text(clamp(doc, a.answer, cw - 12, 2), cx + 6, cy + 16.5, { lineHeightFactor: 1.28 });
    font(doc, 7, "normal", MUTED);
    doc.text(clamp(doc, a.source, cw - 12, 1), cx + 6, cy + ch - 5);
  });
  y += 3 * ch + 2 * gap + 10;

  // Only when something failed: the figures that did not match
  const bad = m.figures.filter((f) => !f.ok);
  if (!m.passed && bad.length) {
    const rows = bad.slice(0, 4);
    const bh = 15 + rows.length * 6 + (bad.length > rows.length ? 5 : 0);
    doc.setDrawColor(...BAD);
    doc.setLineWidth(0.5);
    doc.roundedRect(M, y, CW, bh, 2.5, 2.5, "S");
    font(doc, 9, "bold", BAD);
    doc.text("These figures don't match CoinGecko. Don't rely on them.", M + 6, y + 8);
    rows.forEach((f, i) => {
      const ry = y + 14.5 + i * 6;
      font(doc, 9, "normal", INK);
      doc.text(clamp(doc, f.label, CW - 50, 1), M + 6, ry);
      font(doc, 9, "bold", BAD);
      doc.text(latin(f.value), R - 6, ry, { align: "right" });
    });
    if (bad.length > rows.length) {
      font(doc, 8, "normal", MUTED);
      doc.text(`and ${bad.length - rows.length} more`, M + 6, y + 14.5 + rows.length * 6);
    }
  }

  // Footer: where to re-check, and the one line of small print
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  doc.line(M, H - 26, R, H - 26);
  font(doc, 9, "bold", INK);
  const label = "Every figure and its source:";
  doc.text(label, M, H - 19);
  const lx = M + doc.getTextWidth(label) + 2.5;
  font(doc, 9, "normal", EMBER);
  doc.textWithLink(latin(m.url.replace(/^https?:\/\//, "")), lx, H - 19, { url: m.url });
  font(doc, 7.5, "normal", MUTED);
  doc.text("Data: CoinGecko onchain API. Figures checked by code against saved responses. Not financial advice.", M, H - 13);

  return doc.output("blob");
}
