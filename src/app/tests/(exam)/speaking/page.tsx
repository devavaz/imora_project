import { Suspense } from "react";

import { LoadingPane } from "@/components/ui/spinner";
import { getFreeTestPacks } from "@/lib/pro/server";

import { SpeakingExamFromQuery } from "./speaking-from-query";

// Static: the page used to be force-dynamic only to read `?book=&test=` and
// run the Pro check on the server. It renders nothing pack-specific (cue
// cards come from the shared bank), so the check moved to the client gate in
// `SpeakingExamFromQuery`, fed the free-pack list that `/tests` already
// publishes as Free/Pro badges. Never read cookies() or searchParams here.
export default async function SpeakingExamPage() {
  const freePacks = Array.from(await getFreeTestPacks());

  return (
    <Suspense fallback={<LoadingPane className="min-h-screen" />}>
      <SpeakingExamFromQuery freePacks={freePacks} />
    </Suspense>
  );
}
