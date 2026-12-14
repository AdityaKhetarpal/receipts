import { APERTURE_BLADES } from "./brandSvg";

/** The Proof of Post mark: torn receipts spun into a shutter, on an ember coin. */
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <circle cx="32" cy="30.6" r="30.2" fill="#141414" />
      <circle cx="32" cy="32.4" r="27.5" fill="#ff5a1f" />
      <path d={APERTURE_BLADES} fill="#ffffff" fillRule="evenodd" />
    </svg>
  );
}
