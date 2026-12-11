"use client";

// "Why Proof of Post": a chatbot's confident sentence about BONK, fact-checked line by line
// against the saved check. The vague phrases get highlighted, then each one is answered with
// the real figure. People who prefer reduced motion see the finished state.

import { useEffect, useRef } from "react";

export type FactRow = { said: string; real: string; source: string; verdict: "Close" | "Wrong" | "Checked" };

export default function FactCheck({ rows }: { rows: FactRow[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert: (() => void) | undefined;
    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 72%", once: true } });
        tl.fromTo(".fc-mark", { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%", duration: 0.45, stagger: 0.3, ease: "power2.out" })
          .fromTo(".fc-row", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.18, ease: "power2.out" }, "+=0.1")
          .fromTo(".fc-strike", { scaleX: 0 }, { scaleX: 1, duration: 0.35, stagger: 0.18, ease: "power2.inOut" }, "<0.15");
      }, el);
      revert = () => ctx.revert();
    })();
    return () => revert?.();
  }, []);

  const [a, b, c] = rows;
  return (
    <div ref={ref} className="card overflow-hidden">
      <div className="px-6 sm:px-7 pt-6 sm:pt-7 pb-6">
        <p className="flex items-center gap-2 text-xs font-semibold text-muted">
          <span className="grid place-items-center size-6 rounded-full bg-surface text-[10px] font-bold shadow-[inset_0_0_0_1px_var(--line-2)]" aria-hidden>AI</span>
          A chatbot says
        </p>
        <blockquote className="mt-3 text-[1.3rem] sm:text-[1.45rem] leading-snug tracking-tight">
          &ldquo;BONK has <mark className="fc-mark">{a.said}</mark> and <mark className="fc-mark">{b.said}</mark>. The top wallets hold <mark className="fc-mark">{c.said}</mark>.&rdquo;
        </blockquote>
      </div>
      <div className="border-t border-line bg-[#fbf8f5] px-6 sm:px-7 py-5">
        <p className="flex items-center justify-between gap-3 text-xs font-semibold text-muted">
          <span className="flex items-center gap-2"><span className="tick !size-5" aria-hidden />Proof of Post checks it</span>
          <span>Saved BONK check</span>
        </p>
        <ol className="mt-3 grid gap-2">
          {rows.map((r) => (
            <li key={r.said} className="fc-row grid grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-xl bg-white px-3.5 py-3 shadow-[0_0_0_1px_var(--line)]">
              <span className={`tag justify-center ${r.verdict === "Wrong" ? "tag-bad" : r.verdict === "Close" ? "tag-warn" : "tag-ok"}`}>{r.verdict}</span>
              <p className="min-w-0 text-sm">
                <span className="relative text-muted whitespace-nowrap">{r.said}<span className="fc-strike absolute left-0 right-0 top-1/2 h-px bg-current origin-left" aria-hidden /></span>
                <span className="mx-1.5 text-muted" aria-hidden>→</span>
                <span className="font-semibold">{r.real}</span>
              </p>
              <span className="col-start-2 sm:col-start-auto text-xs text-muted sm:text-right">{r.source}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
