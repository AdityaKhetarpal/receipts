import { NextResponse, type NextRequest } from "next/server";
import { SAVED } from "@/components/answers";

// Saved example memos are a fixed list. Answer anything else under /e/ with a real 404 status
// (the page itself also shows "not found", but a streamed page can't change its status code).
export function proxy(req: NextRequest) {
  const name = req.nextUrl.pathname.split("/")[2] ?? "";
  if (SAVED.some((s) => s.slug === name)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/not-a-saved-memo", req.url), { status: 404 });
}

export const config = { matcher: "/e/:name*" };
