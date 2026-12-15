"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const SRC = "/demo/proof-of-post-demo.mp4";
const POSTER = "/demo/proof-of-post-demo-poster.jpg";

export function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function PlayIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden fill="currentColor">
      <path d="M3 1.6v8.8a.6.6 0 00.9.5l7-4.4a.6.6 0 000-1L3.9 1.1a.6.6 0 00-.9.5z" />
    </svg>
  );
}

/** "Watch the demo": opens the 2-minute demo film in a popup on the page.
 *  footer: quiet text link. hero: a pill with a pulsing play button above the home headline.
 *  nav: a top-bar link with a pulsing dot, on every page. */
export default function DemoVideoButton({ className = "", variant = "footer", onOpen, onClose }: { className?: string; variant?: "footer" | "hero" | "nav" | "menu" | "menuCard"; onOpen?: () => void; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    video.current?.pause();
    setOpen(false);
    opener.current?.focus();
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    closeBtn.current?.focus();
    video.current?.play().catch(() => {});
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => { html.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open, close]);

  return (
    <>
      {variant === "hero" ? (
        <button ref={opener} type="button" onClick={() => { onOpen?.(); setOpen(true); }}
          className={`group inline-flex items-center gap-3 h-11 pl-1.5 pr-5 rounded-full bg-white/15 ring-1 ring-white/35 backdrop-blur-sm text-white text-[15px] font-semibold hover:bg-white/25 transition-colors ${className}`}>
          <span className="demo-pulse relative grid size-8 place-items-center rounded-full bg-white text-[#e8361f]"><PlayIcon size={12} /></span>
          <span className="underline decoration-white/60 decoration-2 underline-offset-[5px] group-hover:decoration-white">Watch the 2-min demo</span>
        </button>
      ) : variant === "nav" ? (
        <button ref={opener} type="button" onClick={() => { onOpen?.(); setOpen(true); }} className={`hdr-link inline-flex items-center gap-2 ${className}`}>
          <span className="demo-dot relative inline-block size-2 rounded-full bg-[#e8361f]" aria-hidden />
          Watch demo
        </button>
      ) : variant === "menuCard" ? (
        <button ref={opener} type="button" onClick={() => { onOpen?.(); setOpen(true); }}
          className={`group mt-6 block w-full overflow-hidden rounded-2xl bg-[#14110f] text-left text-white ring-1 ring-black/10 ${className}`}>
          <span className="relative block aspect-video">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={POSTER} alt="" className="absolute inset-0 size-full object-cover opacity-80 group-hover:opacity-95 transition-opacity" />
            <span className="absolute inset-0 bg-gradient-to-t from-[#14110f] via-[#14110f]/20 to-transparent" />
            <span className="absolute inset-0 grid place-items-center">
              <span className="demo-pulse relative grid size-14 place-items-center rounded-full bg-[#e8361f] text-white shadow-lg"><PlayIcon size={18} /></span>
            </span>
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold tabular-nums">2:15</span>
          </span>
          <span className="block px-4 pb-4 -mt-2 relative">
            <span className="block text-lg font-semibold tracking-tight underline decoration-[#e8361f] decoration-2 underline-offset-[5px]">Watch the 2-min demo</span>
            <span className="mt-1 block text-sm text-white/70">See a token checked, start to finish.</span>
          </span>
        </button>
      ) : variant === "menu" ? (
        <button ref={opener} type="button" onClick={() => { onOpen?.(); setOpen(true); }} className={`flex items-center gap-3 py-4 text-xl font-semibold tracking-tight border-b border-line text-left ${className}`}>
          <span className="demo-pulse relative grid size-7 place-items-center rounded-full bg-[#e8361f] text-white"><PlayIcon size={10} /></span>
          Watch the demo
        </button>
      ) : (
        <button ref={opener} type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-2 text-fg/80 hover:text-fg transition-colors ${className}`}>
          <span className="grid size-5 place-items-center rounded-full bg-fg text-bg"><PlayIcon size={9} /></span>
          Watch the demo
        </button>
      )}
      {open && typeof document !== "undefined" && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Proof of Post demo video" onClick={close}
          className="fixed inset-0 z-[100] grid place-items-center bg-black/80 backdrop-blur-sm p-4 sm:p-8 demo-pop">
          <div className="relative w-full max-w-[1100px]" onClick={(e) => e.stopPropagation()}>
            <button ref={closeBtn} type="button" onClick={close} aria-label="Close video"
              className="absolute -top-12 right-0 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
            <video ref={video} src={SRC} poster={POSTER} controls playsInline preload="metadata"
              className="block w-full aspect-video rounded-2xl bg-black shadow-2xl" />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
