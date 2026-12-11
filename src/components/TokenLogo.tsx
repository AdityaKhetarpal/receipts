"use client";

// A token's CoinGecko logo in a round frame with a thin ember ring, sized to sit beside its name.
// If the image can't load, the ring shows the symbol's first letter on the ember gradient instead.

import { useState } from "react";

export default function TokenLogo({ src, symbol, size = 20, className = "" }: { src?: string; symbol: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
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
    <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={() => setBroken(true)} style={box} className={`token-logo ${className}`} />
  );
}
