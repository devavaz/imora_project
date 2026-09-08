import { lessonBody } from "@/data/admission/bodies";
import { findAdmissionLesson } from "@/data/admission/packages";
import { getAdmissionLessonSources } from "@/data/admission/sources";
import { isFreeAdmissionLesson } from "@/lib/pro/access";
import { canAccessAdmission } from "@/lib/pro/session";
import { LessonClient } from "./lesson-client";

/**
 * The lesson route's server half, and the only reason it exists: it reads the
 * one body being opened — and its citations — and hands them down.
 *
 * `bodies.ts` is the whole 4.2MB admission library. Reading it here keeps it
 * in the server bundle; when the client component fetched its own body, the
 * import chain put every package's lesson text into the browser and /admission
 * shipped 3.26MB of paid material to anyone who loaded the page. `sources.ts`
 * is the same shape one file over — all 24 packages' citation lists, 870KB —
 * and it had the same problem until it moved here. Everything else about the
 * lesson — the params, the progress ticks, the XP — is still the client
 * component's, which is why this stays a wrapper rather than becoming the page.
 *
 * **The Admission gate is enforced here, not only in `ProExamGate`.** The
 * client gate hides the lesson; it cannot un-send it. Without a server check
 * this page renders the whole paid body into the HTML and — being a static
 * route — Next serves that HTML from the full-route cache, so a signed-out
 * visitor reads the lesson and its citations in View Source. Reading the
 * session cookie is also what makes `force-dynamic` mandatory: the page varies
 * by viewer and must never be prerendered. The free primer lessons skip the
 * profile read entirely, so the sample stays open to logged-out readers.
 * `/podcast/[id]` is the same shape one route over.
 */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ packageId: string; lessonSlug: string }>;
}

export default async function AdmissionLessonPage({ params }: Props) {
  const { packageId, lessonSlug } = await params;

  const found = findAdmissionLesson(packageId, lessonSlug);
  const isFree = found ? isFreeAdmissionLesson(found.pkg.slug, found.index) : false;
  const allowed = isFree || (await canAccessAdmission()).allowed;

  // Not allowed: send no body and no citations. The client still renders the
  // paywall (same `isFree`/`hasAdmission` reasoning), it just has nothing paid
  // to leak while it does.
  // Both loaders open just this package, and only for a reader who may read
  // it — a locked lesson costs no load at all.
  const [blocks, sources] = allowed
    ? await Promise.all([
        lessonBody(packageId, lessonSlug),
        getAdmissionLessonSources(packageId, lessonSlug),
      ])
    : [[], []];

  return <LessonClient blocks={blocks} sources={sources} />;
}
