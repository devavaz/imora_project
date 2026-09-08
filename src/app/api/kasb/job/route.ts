import { NextResponse } from "next/server";

import { fieldSources, findField, findJob } from "@/data/kasb/it";
import { pickJobSources } from "@/data/kasb/sources-core";
import { apiBadRequest, apiError, apiNotFound } from "@/lib/api-error";
import { jobBody } from "@/lib/kasb/body";
import { getUser } from "@/lib/auth-server";
import { getUserIsPro } from "@/lib/pro/session";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * One job's paid half — the six researched questions the panel prints below
 * the pay table (`lib/kasb/body`).
 *
 * The career-map pages are statically generated and always will be: there are
 * ~800 of them and they are what search indexes. So the Pro gate cannot live
 * on the page, and it lives here instead — the build strips the body out of
 * every locked field's HTML, and this is the only way back to it. Same shape
 * as `/api/vocab/corpus`: the gate is applied on the server, so the bundle
 * ships nothing to gate afterwards.
 *
 * A signed-out reader is not a 401. The free field's bodies ship with the
 * page and never reach here, and everything else is an honest 403 — "this is
 * Pro", which is what the panel is already saying on screen.
 *
 * `private` + `Vary: Cookie`: the answer depends on the session, and a shared
 * cache holding one Pro reader's copy would hand the paid text to the next
 * visitor on the same CDN node.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const fieldSlug = searchParams.get("field") ?? "";
  const jobId = searchParams.get("job") ?? "";
  if (!fieldSlug || !jobId) return apiBadRequest("field and job are required");

  const user = await getUser();
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
    scope: "kasb.job",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const field = findField(fieldSlug);
    const job = field ? await findJob(field.slug, jobId) : null;
    if (!field || !job) return apiNotFound("No such job");

    const allowed =
      isKasbFieldFree(field.slug) || (user ? await getUserIsPro(user.uid) : false);
    if (!allowed) {
      return NextResponse.json(
        { error: "This field is included with Imora Pro.", code: "PRO_ONLY" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    // The citations travel with the prose they cite. They are also the other
    // half of the leak this route closed: the map page used to hand the panel
    // every job in the field *and* every citation in the field, so one locked
    // page carried the whole dossier's provenance.
    return NextResponse.json(
      { body: jobBody(job), sources: pickJobSources(await fieldSources(field.slug), job.id) },
      {
        headers: {
          "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
          Vary: "Cookie",
        },
      },
    );
  } catch (error) {
    return apiError(error, "Could not load this job");
  }
}
