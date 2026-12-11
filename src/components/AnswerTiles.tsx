"use client";

// "What you get": the six answers as data tiles, filled with the saved BONK check.
// Bars grow and tiles rise in as the section scrolls into view; reduced motion shows them still.

import { useEffect, useRef } from "react";

export type Tile = {
  q: string;
  big: string;
  caption: string;
  source: string;
  tone?: "ok" | "bad";
  bars?: { label: string; pct: number; value: string; hi?: boolean }[];
  pills?: { label: string; value: string; bad?: boolean }[];
  off?: boolean;
};

export default function AnswerTiles({ tiles }: { tiles: Tile[] }) {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert: (() => void) | undefined;
    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 78%", once: true } });
        tl.fromTo(".at-tile", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.08, ease: "power2.out" })
          .fromTo(".at-fill", { scaleX: 0 }, { scaleX: 1, duration: 0.8, stagger: 0.06, ease: "power3.out" }, "-=0.3");
      }, el);
      revert = () => ctx.revert();
    })();
    return () => revert?.();
  }, []);

  return (
    <ol ref={ref} className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {tiles.map((t, i) => (
        <li key={t.q} className="at-tile group relative flex flex-col rounded-[22px] bg-[#22100b] p-6 shadow-[inset_0_0_0_1px_rgba(255,210,184,.08)] transition-shadow hover:shadow-[inset_0_0_0_1px_rgba(255,90,31,.55)]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-acc-2">{String(i + 1).padStart(2, "0")}</span>
            <span className="text-band-muted/70">{t.source}</span>
          </div>
          <h3 className="mt-4 text-lg font-semibold text-white">{t.q}</h3>
          <p className={`mt-5 text-[2.5rem] leading-none font-semibold tracking-tight ${t.tone === "bad" ? "text-[#ff8a6b]" : t.tone === "ok" ? "text-[#7be0a6]" : "text-white"}`}>{t.big}</p>
          <p className="mt-2 text-sm text-band-muted">{t.caption}</p>
          <div className="mt-auto pt-6">
            {t.bars && (
              <div className="grid gap-2.5">
                {t.bars.map((b) => (
                  <div key={b.label}>
                    <div className="flex justify-between text-[11px] text-band-muted/80"><span>{b.label}</span><span className="font-mono">{b.value}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className={`at-fill h-full rounded-full origin-left ${b.hi ? "bg-gradient-to-r from-[#e8361f] to-[#ff8a4c]" : "bg-white/35"}`} style={{ width: `${Math.max(2, Math.min(100, b.pct))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {t.off !== undefined && (
              <div className="flex items-center gap-2.5 text-[11px] text-band-muted/80">
                <span className={`relative inline-block h-5 w-9 rounded-full ${t.off ? "bg-white/15" : "bg-[#e8361f]"}`} aria-hidden>
                  <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${t.off ? "left-0.5" : "left-[18px]"}`} />
                </span>
                {t.off ? "Switched off for good" : "Still switched on"}
              </div>
            )}
            {t.pills && (
              <div className="flex gap-2">
                {t.pills.map((p) => (
                  <span key={p.label} className="rounded-full bg-white/8 px-3 py-1 text-[11px] text-band-muted">{p.label} <span className={`font-mono ${p.bad ? "text-[#ff8a6b]" : "text-[#7be0a6]"}`}>{p.value}</span></span>
                ))}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
