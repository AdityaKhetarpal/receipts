import { NextResponse, type NextRequest } from "next/server";
import { EXAMPLES } from "@/lib/examples";

// Example tokens are a fixed list (saved memo or a "run it live" link). Answer anything else under /e/ with a real 404 status
// (the page itself also shows "not found", but a streamed page can't change its status code).
export function proxy(req: NextRequest) {
  const name = req.nextUrl.pathname.split("/")[2] ?? "";
  if (EXAMPLES.some((s) => s.slug === name)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/not-a-saved-memo", req.url), { status: 404 });
}

export const config = { matcher: "/e/:name*" };
