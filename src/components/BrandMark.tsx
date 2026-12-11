/** The Proof of Post mark: a check inside a rounded square. */
export default function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="pp-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a2f" />
          <stop offset="1" stopColor="#c22a12" />
        </linearGradient>
      </defs>
      <rect width="26" height="26" rx="7.5" fill="#141414" />
      <path d="M7.4 13.4l3.7 3.7 7.6-8.1" fill="none" stroke="url(#pp-mark)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
