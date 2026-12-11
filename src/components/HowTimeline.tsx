"use client";

// "How it works" as an animated timeline instead of four boxes. An ember line draws along the
// steps as you scroll (GSAP ScrollTrigger), and each step has a small looping picture of what it does.
// People who prefer reduced motion get the finished picture with no movement.

import { useEffect, useRef } from "react";

type Step = { n: string; t: string; b: string };

function FetchScene() {
  return (
    <svg viewBox="0 0 160 110" className="how-scene" aria-hidden>
      <g className="how-packets">
        {[0, 1, 2].map((i) => (
          <g key={i} className="how-packet" style={{ animationDelay: `${i * 0.6}s` }} transform={`translate(${44 + i * 26} 0)`}>
            <rect x="-11" y="-8" width="22" height="16" rx="5" fill="#ff5a1f" />
            <text x="0" y="4" textAnchor="middle" fontSize="9" fontFamily="ui-monospace,monospace" fill="#fff">{"{}"}</text>
          </g>
        ))}
      </g>
      <ellipse cx="80" cy="74" rx="40" ry="9" fill="#fde3d6" stroke="#e8361f" strokeWidth="1.5" />
      <path d="M40 74v18c0 5 18 9 40 9s40-4 40-9V74" fill="#fff4ee" stroke="#e8361f" strokeWidth="1.5" />
      <path d="M40 84c0 5 18 9 40 9s40-4 40-9" fill="none" stroke="#e8361f" strokeWidth="1" opacity=".5" />
      <ellipse cx="80" cy="74" rx="40" ry="9" fill="none" stroke="#e8361f" strokeWidth="1.5" />
    </svg>
  );
}

function CalcScene() {
  const bars = [34, 52, 26, 60, 42];
  return (
    <svg viewBox="0 0 160 110" className="how-scene" aria-hidden>
      <line x1="22" y1="96" x2="138" y2="96" stroke="#e7d9cf" strokeWidth="2" strokeLinecap="round" />
      {bars.map((h, i) => (
        <rect key={i} className="how-bar" style={{ animationDelay: `${i * 0.18}s`, transformOrigin: `${30 + i * 22 + 7}px 96px` }}
          x={30 + i * 22} y={96 - h} width="14" height={h} rx="4" fill={i === 3 ? "#e8361f" : "#ffb38a"} />
      ))}
      <path className="how-trend" d="M37 70 L59 50 L81 76 L103 40 L125 58" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
  );
}

function WriteScene() {
  return (
    <svg viewBox="0 0 160 110" className="how-scene" aria-hidden>
      <rect className="how-line" style={{ animationDelay: "0s" }} x="22" y="26" width="116" height="7" rx="3.5" fill="#e7d9cf" />
      <rect className="how-line" style={{ animationDelay: ".5s" }} x="22" y="44" width="54" height="7" rx="3.5" fill="#e7d9cf" />
      <g className="how-ref">
        <rect x="82" y="40" width="44" height="15" rx="7.5" fill="#ff5a1f" />
        <text x="104" y="51" textAnchor="middle" fontSize="9" fontWeight="700" fontFamily="ui-monospace,monospace" fill="#fff">$ref</text>
      </g>
      <rect className="how-line" style={{ animationDelay: "1s" }} x="22" y="64" width="96" height="7" rx="3.5" fill="#e7d9cf" />
      <rect className="how-line" style={{ animationDelay: "1.5s" }} x="22" y="82" width="70" height="7" rx="3.5" fill="#e7d9cf" />
      <rect className="how-caret" x="96" y="79" width="2.5" height="13" rx="1" fill="#141414" />
    </svg>
  );
}

function CheckScene() {
  return (
    <svg viewBox="0 0 160 110" className="how-scene" aria-hidden>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${20 + i * 26})`}>
          <circle cx="34" cy="10" r="9" fill="#e9f7ee" />
          <path className="how-tick" style={{ animationDelay: `${i * 0.45}s` }} d="M29.5 10.2l3 3 6-6.2" fill="none" stroke="#1f8a4c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
          <rect x="52" y="6" width={i === 1 ? 62 : 80} height="8" rx="4" fill="#e7d9cf" />
        </g>
      ))}
      <g className="how-stamp">
        <rect x="96" y="76" width="54" height="22" rx="11" fill="#1f8a4c" />
        <text x="123" y="91" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">Verified</text>
      </g>
    </svg>
  );
}

const SCENES = [FetchScene, CalcScene, WriteScene, CheckScene];

export default function HowTimeline({ steps }: { steps: Step[] }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.add("is-static"); return; }
    let cleanup = () => {};
    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const vertical = window.matchMedia("(max-width: 767px)").matches;
        gsap.fromTo(".how-progress", vertical ? { scaleY: 0 } : { scaleX: 0 }, {
          ...(vertical ? { scaleY: 1 } : { scaleX: 1 }), ease: "none",
          scrollTrigger: { trigger: el, start: "top 75%", end: vertical ? "bottom 60%" : "center 45%", scrub: 0.6 },
        });
        gsap.utils.toArray<HTMLElement>(".how-step").forEach((step) => {
          gsap.from(step, {
            y: 36, opacity: 0, duration: 0.8, ease: "power3.out",
            scrollTrigger: { trigger: step, start: "top 85%", onEnter: () => step.classList.add("is-on") },
          });
        });
      }, el);
      cleanup = () => ctx.revert();
    })();
    return () => cleanup();
  }, []);

  return (
    <div ref={root} className="how-timeline mt-12">
      <div className="how-track" aria-hidden><span className="how-progress" /></div>
      <ol className="grid md:grid-cols-4 gap-10 md:gap-6">
        {steps.map((s, i) => {
          const Scene = SCENES[i];
          return (
            <li key={s.n} className="how-step">
              <span className="how-node" aria-hidden>{s.n}</span>
              <div className="how-body">
                <Scene />
                <h3 className="mt-4 text-xl font-semibold tracking-tight">{s.t}</h3>
                <p className="mt-2 text-muted leading-relaxed">{s.b}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
