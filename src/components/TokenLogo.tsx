"use client";

// A token's CoinGecko logo in a round frame with a hairline edge, sized to sit beside its name.
// If the image can't load, the frame shows the symbol's first letter on the ember gradient instead.

import { useEffect, useRef, useState } from "react";

export default function TokenLogo({ src, symbol, size = 20, className = "" }: { src?: string; symbol: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // An image that failed before the page hydrated never fires onError, so check it once on mount.
  useEffect(() => { const el = img.current; if (el && el.complete && el.naturalWidth === 0) setBroken(true); }, []);
  const box = { width: size, height: size };
  if (!src || broken) {
    return (
      <span aria-hidden="true" style={{ ...box, fontSize: Math.round(size * 0.5) }}
        className={`token-logo token-logo-fallback ${className}`}>
        {symbol.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small remote logo, no optimisation needed
    <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={() => setBroken(true)} style={box} className={`token-logo ${className}`} />
  );
}
