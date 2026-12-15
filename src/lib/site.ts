// The site's public address and name, for metadata, the sitemap and robots.txt.
// On Vercel, VERCEL_PROJECT_PRODUCTION_URL is the production domain on every deployment,
// so previews point canonicals at production instead of at themselves.
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const SITE_NAME = "Proof of Post";

/** Personal or one-off pages (a wallet's history, a paid memo, a watch): reachable by link, kept out of search. */
export const PRIVATE_ROBOTS = { index: false, follow: true } as const;

/** The one share image every page uses on X, LinkedIn and other link previews. */
export const OG_IMAGES = [{ url: "/og-share.png", width: 1200, height: 630, alt: "Proof of Post: is that shill post true? Paste the post and get a verdict on every claim. proofofpost.vercel.app" }];
