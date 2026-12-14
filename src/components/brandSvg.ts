// The Proof of Post logo: torn receipts spun into a camera shutter, on an ember coin with an offset ink rim.
// Drawn on a 64 grid. Source and every size: receipts-logos/v3 (07-receipt-aperture).
export const APERTURE_BLADES = "M35.6 17.4L36.5 16.5L31.9 12L25.1 12L25.1 18.8L35.6 29.2ZM23.9 19.2L23.9 18L17.5 18L12.7 22.8L17.5 27.6L32.3 27.6ZM45.1 24.3L46.4 24.3L46.4 17.9L41.6 13.1L36.8 17.9L36.8 32.7ZM47 36L47.9 36.9L52.4 32.3L52.4 25.5L45.6 25.5L35.2 36ZM17 28.8L16.1 27.9L11.6 32.5L11.6 39.3L18.4 39.3L28.8 28.8ZM18.9 40.5L17.6 40.5L17.6 46.9L22.4 51.7L27.2 46.9L27.2 32.1ZM40.1 45.5L40.1 46.8L46.5 46.8L51.3 42L46.5 37.2L31.7 37.2ZM28.4 47.4L27.5 48.3L32.1 52.8L38.9 52.8L38.9 46L28.4 35.6Z";

export const APERTURE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
  '<circle cx="32" cy="30.6" r="30.2" fill="#141414"/>' +
  '<circle cx="32" cy="32.4" r="27.5" fill="#ff5a1f"/>' +
  `<path d="${APERTURE_BLADES}" fill="#ffffff" fill-rule="evenodd"/></svg>`;

/** For next/og images, which take the logo as a data URL. btoa works in Node and the browser. */
export const APERTURE_DATA_URL = `data:image/svg+xml;base64,${btoa(APERTURE_SVG)}`;
