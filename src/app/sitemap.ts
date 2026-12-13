import type { MetadataRoute } from "next";
import { SAVED } from "@/components/answers";
import { SITE_URL } from "@/lib/site";

// Public pages only. Paid memos, watches and wallet pages are personal and stay out.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/check`, changeFrequency: "weekly", priority: 0.9 },
    ...["how", "examples", "pricing", "faq"].map((p) => ({ url: `${SITE_URL}/${p}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...SAVED.map((s) => ({ url: `${SITE_URL}/e/${s.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
  ];
}
