"use client";

// "Try to fake a number" with a small "i" inside the button. Hovering or focusing the "i"
// (or tapping it on a touch screen) opens a short explanation. The note is drawn in a portal
// with fixed positioning, so no card or overflow can cut it off, and it flips above the
// button when there isn't room below.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export const FAKE_HELP =
  "This tests the checker. It raises one figure in the memo by 25%, only in your browser. " +
  "The checker then compares every figure with the saved CoinGecko data and flags the changed one in red. " +
  "It shows a number can't be quietly edited, not even by us. Nothing is saved, and Undo puts it back.";

const NOTE_W = 320, GAP = 8, EDGE = 12;

export default function FakeButton({
  onClick, disabled, className = "btn-ghost", align = "left",
}: { onClick: () => void; disabled?: boolean; className?: string; align?: "left" | "right" }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const info = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const open = hover || pinned;
  // On a solid (dark) button the "i" sits on dark ink, so draw it in white.
  const onDark = !/ghost/.test(className);

  const place = useCallback(() => {
    const b = wrap.current?.getBoundingClientRect();
    if (!b) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const width = Math.min(NOTE_W, vw - EDGE * 2);
    let left = align === "right" ? b.right - width : b.left;
    left = Math.max(EDGE, Math.min(left, vw - width - EDGE));
    const h = note.current?.offsetHeight ?? 150;
    const below = b.bottom + GAP;
    const top = below + h > vh - EDGE && b.top - GAP - h > EDGE ? b.top - GAP - h : below;
    setPos({ top, left, width });
  }, [align]);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!info.current?.contains(t) && !note.current?.contains(t)) { setPinned(false); setHover(false); }
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setPinned(false); setHover(false); } };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, place]);

  const toggle = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); setPinned((p) => !p); };

  return (
    <span ref={wrap} className="relative inline-flex">
      <button onClick={onClick} disabled={disabled} className={className} style={{ paddingRight: 44 }} aria-describedby={id}>
        Try to fake a number
      </button>
      <span
        ref={info}
        role="button"
        tabIndex={0}
        aria-label="What does Try to fake a number mean?"
        aria-expanded={open}
        aria-controls={id}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setHover(false); }}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={toggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggle(e); }}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 grid size-[22px] cursor-help place-items-center rounded-full border border-current/30 text-[12px] font-semibold italic leading-none opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: onDark ? "#fff" : undefined, borderColor: onDark ? "rgba(255,255,255,.55)" : undefined, zIndex: 1 }}
      >i</span>
      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={note}
          id={id}
          role="tooltip"
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width ?? NOTE_W, zIndex: 1000 }}
          className="rounded-xl bg-neutral-900 p-3.5 text-left text-[13px] font-normal leading-relaxed text-white shadow-xl"
        >
          <strong className="mb-1 block text-[13px]">What does this do?</strong>
          {FAKE_HELP}
        </div>,
        document.body,
      )}
    </span>
  );
}
