"use client";

// Small motion helpers for the answer cards and the pay button. Each one does a single job:
//   writeIn   - Manim-style "Write": each answer is traced as an outline, then filled in.
//   proofBar  - anime.js: "N of N figures match" counts up while a thin line fills, then the badge pops.
//   fakeOut   - TweenJS: the faked row shakes and the badge pops when the check catches it.
//   magnetic  - Motion: the pay button leans a few pixels towards the cursor, then springs back.
//   sharePng  - draws the six answers onto a canvas and downloads a PNG.
// Everything respects prefers-reduced-motion.

import { APERTURE_BLADES } from "./brandSvg";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function writeIn(els: HTMLElement[]) {
  if (reduced()) return;
  els.forEach((el, i) => {
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(
      [
        { clipPath: "inset(0 100% 0 0)", color: "transparent", WebkitTextStroke: "0.6px currentColor" },
        { clipPath: "inset(0 0 0 0)", color: "transparent", WebkitTextStroke: "0.6px #141414", offset: 0.65 },
        { clipPath: "inset(0 0 0 0)", color: "inherit", WebkitTextStroke: "0px transparent" },
      ],
      { duration: 900, delay: i * 160, easing: "ease-in-out", fill: "backwards" },
    );
  });
}

export async function proofBar(opts: { line: HTMLElement | null; count: HTMLElement | null; badge: HTMLElement | null; total: number }) {
  const { line, count, badge, total } = opts;
  if (reduced() || !line || !count) { if (count) count.textContent = String(total); return; }
  const { animate } = await import("animejs");
  const o = { n: 0 };
  if (badge) badge.style.opacity = "0";
  animate(line, { scaleX: [0, 1], duration: 1100, ease: "inOutQuad" });
  animate(o, {
    n: total, duration: 1100, ease: "inOutQuad",
    onUpdate: () => { count.textContent = String(Math.round(o.n)); },
    onComplete: () => { count.textContent = String(total); if (badge) animate(badge, { opacity: [0, 1], scale: [0.7, 1], duration: 450, ease: "outBack(2)" }); },
  });
}

export async function fakeOut(row: HTMLElement | null, badge: HTMLElement | null) {
  if (reduced()) return;
  // @ts-expect-error TweenJS ships no types
  const { Tween, Ease } = await import("@createjs/tweenjs");
  if (row) {
    const o = { x: 0 };
    Tween.get(o, { override: true, onChange: () => { row.style.transform = `translateX(${o.x}px)`; } })
      .to({ x: -6 }, 60).to({ x: 6 }, 70).to({ x: -4 }, 70).to({ x: 3 }, 60).to({ x: 0 }, 120, Ease.quadOut);
  }
  if (badge) {
    const s = { k: 0.6 };
    Tween.get(s, { override: true, onChange: () => { badge.style.transform = `scale(${s.k})`; } }).to({ k: 1.08 }, 180, Ease.backOut).to({ k: 1 }, 140);
  }
}

/** Returns a cleanup function. */
export function magnetic(el: HTMLElement | null, zone: HTMLElement | null = el?.parentElement ?? null): () => void {
  if (!el || !zone || reduced() || !window.matchMedia("(hover: hover)").matches) return () => {};
  let stop = false;
  let animate: typeof import("motion").animate | null = null;
  import("motion").then((m) => { if (!stop) animate = m.animate; });
  const move = (e: PointerEvent) => {
    if (!animate) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const pull = Math.max(0, 1 - Math.hypot(dx, dy) / 110);
    animate(el, { x: dx * 0.16 * pull, y: dy * 0.22 * pull }, { type: "spring", stiffness: 300, damping: 20 });
  };
  const leave = () => { if (animate) animate(el, { x: 0, y: 0 }, { type: "spring", stiffness: 300, damping: 14 }); };
  zone.addEventListener("pointermove", move);
  zone.addEventListener("pointerleave", leave);
  return () => { stop = true; zone.removeEventListener("pointermove", move); zone.removeEventListener("pointerleave", leave); };
}

type ShareRow = { question: string; answer: string; status: string };
export async function sharePng(o: { title: string; sub: string; rows: ShareRow[]; link: string; filename: string }) {
  const S = 2, W = 1000, rowH = 74, H = 150 + o.rows.length * rowH + 70;
  const cv = document.createElement("canvas");
  cv.width = W * S; cv.height = H * S;
  const g = cv.getContext("2d")!;
  g.scale(S, S);
  try { await document.fonts.ready; } catch {}
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  g.fillStyle = "#f5f1ec"; g.fillRect(0, 0, W, H);
  // card
  g.fillStyle = "#ffffff"; roundRect(g, 24, 24, W - 48, H - 48, 18); g.fill();
  g.fillStyle = "#141414"; g.font = `700 30px ${font}`; g.fillText(o.title, 56, 82);
  g.fillStyle = "#5c524b"; g.font = `400 17px ${font}`; g.fillText(o.sub, 56, 112);
  o.rows.forEach((r, i) => {
    const y = 140 + i * rowH;
    g.strokeStyle = "#e4dad0"; g.lineWidth = 1; roundRect(g, 56, y, W - 112, rowH - 10, 8); g.stroke();
    const ok = r.status !== "fail" && r.status !== "missing" && !/^Unknown|^Not enough/.test(r.answer);
    g.fillStyle = ok ? "#141414" : "#d3c4b6"; g.beginPath(); g.arc(86, y + (rowH - 10) / 2, 13, 0, Math.PI * 2); g.fill();
    if (ok) { g.strokeStyle = "#ffd2b8"; g.lineWidth = 2.4; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(80, y + 32); g.lineTo(85, y + 37); g.lineTo(93, y + 27); g.stroke(); }
    else { g.fillStyle = "#fff"; g.font = `700 14px ${font}`; g.textAlign = "center"; g.fillText("?", 86, y + 37); g.textAlign = "left"; }
    g.fillStyle = "#5c524b"; g.font = `500 15px ${font}`; g.fillText(r.question, 116, y + 25);
    g.fillStyle = "#141414"; g.font = `650 20px ${font}`; g.fillText(r.answer, 116, y + 51);
  });
  drawMark(g, 56, H - 66, 26);
  g.fillStyle = "#8a7d74"; g.font = `500 14px ${font}`;
  g.fillText(`Proof of Post · Data by CoinGecko API · ${o.link}`, 92, H - 48);
  const blob: Blob | null = await new Promise((res) => cv.toBlob(res, "image/png"));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = o.filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** The receipt-aperture logo, drawn at (x, y) with the given size in px. */
function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y); g.scale(size / 64, size / 64);
  g.fillStyle = "#141414"; g.beginPath(); g.arc(32, 30.6, 30.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ff5a1f"; g.beginPath(); g.arc(32, 32.4, 27.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffffff"; g.fill(new Path2D(APERTURE_BLADES), "evenodd");
  g.restore();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
