import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge middleware (Next 16 `proxy.ts`).
 * - Landing `/` stays a fully static page for LCP; session holders bounce to
 *   /home here so we never call cookies() inside the page itself.
 * - API responses get `x-request-id` (honours an incoming id from proxies/mobile).
 * Auth for APIs still lives in AuthContext + firebase-admin.
 *
 * Next 16 allows only this file, not a sibling `middleware.ts`.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    const session = request.cookies.get("__session")?.value;
    if (session && !request.nextUrl.searchParams.has("__preview")) {
      return NextResponse.redirect(new URL("/home", request.url));
    }
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    const id = request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
    const headers = new Headers(request.headers);
    headers.set("x-request-id", id);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set("x-request-id", id);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
