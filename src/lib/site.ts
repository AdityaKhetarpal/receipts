// The site's public address and name, for metadata, the sitemap and robots.txt.
// On Vercel, VERCEL_PROJECT_PRODUCTION_URL is the production domain on every deployment,
// so previews point canonicals at production instead of at themselves.
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const SITE_NAME = "Proof of Post";

/** Personal or one-off pages (a wallet's history, a paid memo, a watch): reachable by link, kept out of search. */
export const PRIVATE_ROBOTS = { index: false, follow: true } as const;
