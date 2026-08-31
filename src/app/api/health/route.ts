import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness probe for uptime monitors and load balancers.
 * Does not touch Neon, Firebase, or R2 — a failing dependency must not
 * take the probe down, and a 1-minute ping must not become a bill.
 *
 * `/healthz` rewrites here (k8s convention).
 */
export async function GET() {
  return NextResponse.json(
    { ok: true, status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
