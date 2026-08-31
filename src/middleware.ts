import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * Stamp every API response with `x-request-id` so a client report, a
 * serverless log line, and an uptime check can be tied together. Honours an
 * incoming id (proxies, mobile) instead of minting a second one.
 */
export function middleware(request: NextRequest) {
  const id = request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set("x-request-id", id);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-request-id", id);
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
