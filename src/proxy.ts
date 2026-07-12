import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge middleware (Next 16 `proxy.ts`).
 * - Landing `/` stays a fully static page for LCP; session holders bounce to
 *   /home here so we never call cookies() inside the page itself.
 * Auth for APIs still lives in AuthContext + firebase-admin.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    const session = request.cookies.get("__session")?.value;
    if (session) {
      return NextResponse.redirect(new URL("/home", request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
