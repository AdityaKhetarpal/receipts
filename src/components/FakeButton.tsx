"use client";

// "Try to fake a number" with a short explanation: shown on hover or keyboard focus,
// and toggled by the "?" button for touch screens.
import { useEffect, useId, useRef, useState } from "react";

export const FAKE_HELP =
  "This tests the checker. It raises one figure in the memo by 25%, only in your browser. " +
  "The checker then compares every figure with the saved CoinGecko data and flags the changed one in red. " +
  "It shows a number can't be quietly edited, not even by us. Nothing is saved, and Undo puts it back.";

export default function FakeButton({
  onClick, disabled, className = "btn-ghost", align = "left",
}: { onClick: () => void; disabled?: boolean; className?: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const side = align === "right" ? "left-0 sm:left-auto sm:right-0" : "left-0";
  return (
    <span ref={ref} className="group relative inline-flex items-center gap-1.5">
      <button onClick={onClick} disabled={disabled} className={className} aria-describedby={id}>Try to fake a number</button>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="What does Try to fake a number mean?"
        aria-expanded={open}
        aria-controls={id}
        className="grid place-items-center size-7 shrink-0 rounded-full border border-black/15 bg-white text-[13px] font-semibold text-neutral-700 hover:border-black/40"
      >?</button>
      <span
        id={id}
        role="tooltip"
        className={`${open ? "block" : "hidden"} group-hover:block group-focus-within:block absolute ${side} top-full z-40 mt-2 w-[min(320px,calc(100vw-48px))] rounded-xl bg-neutral-900 p-3.5 text-left text-[13px] font-normal leading-relaxed text-white shadow-xl`}
      >
        <strong className="block mb-1 text-[13px]">What does this do?</strong>
        {FAKE_HELP}
      </span>
    </span>
  );
}
