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

/** "Watch the demo" in the footer: opens the 2-minute demo film in a popup on the page. */
export default function DemoVideoButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    video.current?.pause();
    setOpen(false);
    opener.current?.focus();
  }, []);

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
      <button ref={opener} type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-2 text-fg/80 hover:text-fg transition-colors ${className}`}>
        <span className="grid size-5 place-items-center rounded-full bg-fg text-bg"><PlayIcon size={9} /></span>
        Watch the demo
      </button>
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
