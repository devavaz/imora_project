import { lessonBody } from "@/data/admission/bodies";
import { LessonClient } from "./lesson-client";

/**
 * The lesson route's server half, and the only reason it exists: it reads the
 * one body being opened and hands it down.
 *
 * `bodies.ts` is the whole 4.2MB admission library. Reading it here keeps it
 * in the server bundle; when the client component fetched its own body, the
 * import chain put every package's lesson text into the browser and /admission
 * shipped 3.26MB of paid material to anyone who loaded the page. Everything
 * else about the lesson — the params, the progress ticks, the XP, the Pro
 * gate — is still the client component's, which is why this stays a wrapper
 * rather than becoming the page.
 */
interface Props {
  params: Promise<{ packageId: string; lessonSlug: string }>;
}

export default async function AdmissionLessonPage({ params }: Props) {
  const { packageId, lessonSlug } = await params;
  return <LessonClient blocks={lessonBody(packageId, lessonSlug)} />;
}
