// External link step of the Blink: sends the user to their memo page.
import { ACTIONS_CORS_HEADERS } from "@solana/actions";


export function OPTIONS() {
  return new Response(null, { headers: ACTIONS_CORS_HEADERS });
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const sig = url.searchParams.get("sig") ?? "";
  return Response.json(
    { type: "external-link", externalLink: `${url.origin}/r/${encodeURIComponent(sig)}` },
    { headers: ACTIONS_CORS_HEADERS },
  );
}
