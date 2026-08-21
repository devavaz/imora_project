import { NextResponse } from "next/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const limited = await checkRateLimit(callerKey(req), {
    scope: "client-error",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const body = (await req.json().catch(() => ({}))) as {
    message?: unknown;
    stack?: unknown;
    digest?: unknown;
    path?: unknown;
  };

  console.error("[client-error]", {
    message: typeof body.message === "string" ? body.message.slice(0, 500) : "unknown",
    digest: typeof body.digest === "string" ? body.digest.slice(0, 80) : undefined,
    path: typeof body.path === "string" ? body.path.slice(0, 200) : undefined,
    stack: typeof body.stack === "string" ? body.stack.slice(0, 2000) : undefined,
  });

  return NextResponse.json({ ok: true });
}
