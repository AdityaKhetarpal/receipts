"use client";

// "How it works" as a timeline. Each step has one simple picture that plays once, one step
// after another, while the line fills to that step. Reduced motion shows the finished pictures.

import { useEffect, useRef } from "react";

type Step = { n: string; t: string; b: string };

function FetchScene() {
  return (
    <svg viewBox="0 0 160 90" className="how-scene" aria-hidden>
      <rect className="how-chip" x="66" y="4" width="28" height="18" rx="6" fill="#ff5a1f" />
      <path d="M44 52c0-5 16-9 36-9s36 4 36 9v22c0 5-16 9-36 9s-36-4-36-9z M44 52c0 5 16 9 36 9s36-4 36-9" fill="#fff4ee" stroke="#e8361f" strokeWidth="2" />
    </svg>
  );
}

function CalcScene() {
  return (
    <svg viewBox="0 0 160 90" className="how-scene" aria-hidden>
      <circle cx="80" cy="45" r="32" fill="none" stroke="#f1e6dd" strokeWidth="10" />
      <circle className="how-draw" cx="80" cy="45" r="32" fill="none" stroke="#e8361f" strokeWidth="10" strokeLinecap="round" pathLength={1} style={{ ["--to" as string]: 0.35 }} transform="rotate(-90 80 45)" />
    </svg>
  );
}

function WriteScene() {
  return (
    <svg viewBox="0 0 160 90" className="how-scene" aria-hidden>
      <rect className="how-grow" x="28" y="30" width="104" height="9" rx="4.5" fill="#e7d9cf" />
      <rect className="how-grow how-late" x="28" y="52" width="64" height="9" rx="4.5" fill="#e7d9cf" />
    </svg>
  );
}

function CheckScene() {
  return (
    <svg viewBox="0 0 160 90" className="how-scene" aria-hidden>
      <circle cx="80" cy="45" r="30" fill="#e9f7ee" />
      <path className="how-draw" d="M66 46l9 9 19-20" fill="none" stroke="#1f8a4c" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
  );
}

const SCENES = [FetchScene, CalcScene, WriteScene, CheckScene];

export default function HowTimeline({ steps }: { steps: Step[] }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const steps = Array.from(el.querySelectorAll<HTMLElement>(".how-step"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("is-static");
      el.style.setProperty("--p", "1");
      return;
    }
    // One step at a time: 01 plays, then 02, then 03, then 04. Each plays once and stays done.
    // It starts when the section comes into view and replays the next time it does.
    let timers: number[] = [];
    const reset = () => {
      timers.forEach(clearTimeout); timers = [];
      steps.forEach((s) => s.classList.remove("is-on"));
      el.style.setProperty("--p", "0");
    };
    const play = () => {
      reset();
      steps.forEach((s, i) => timers.push(window.setTimeout(() => {
        s.classList.add("is-on");
        el.style.setProperty("--p", String((i + 1) / steps.length));
      }, 300 + i * 1100)));
    };
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? play() : reset()), { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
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
