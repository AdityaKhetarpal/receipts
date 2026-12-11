// Example tokens: the quick-pick chips on the home page and the saved receipts under /e/<slug>.
// "saved" means public/examples/<slug>.json exists (a real past run). Generate missing ones with:
//   npx tsx --env-file=.env scripts/save-examples.mts
// Majors and stocks use their Solana versions on CoinGecko: wrapped SOL, Coinbase's cbBTC,
// Wormhole-bridged ETH, and the xStocks tokenized shares (TSLAx, NVDAx).
import list from "./examples.json";

// logo: the token's image_url from CoinGecko's onchain token endpoint, as logged in its saved receipt.
export type Example = { slug: string; label: string; symbol: string; name: string; address: string; saved: boolean; logo?: string };

export const EXAMPLES: Example[] = list;
export const SAVED_EXAMPLES = EXAMPLES.filter((e) => e.saved);
export const exampleByAddress = (address: string) => EXAMPLES.find((e) => e.address === address);
export const exampleBySlug = (slug: string) => EXAMPLES.find((e) => e.slug === slug);
