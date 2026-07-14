import { getUser } from "@/lib/auth-server";
import { getHomePayload, toPlainHomePayload } from "@/lib/home-data";
import HomeClient from "./home-client";

export const dynamic = "force-dynamic";

/**
 * Server shell: verify __session cookie and load the dashboard payload so the
 * first HTML response already contains home data — no wait on client Firebase
 * auth + /api/home waterfall for returning users.
 */
export default async function HomePage() {
  const user = await getUser();

  if (!user) {
    return <HomeClient initialData={null} initialUid={null} />;
  }

  try {
    const payload = toPlainHomePayload(await getHomePayload(user));
    // HomeClient types are a structural subset of the server payload.
    return (
      <HomeClient
        initialData={payload as Parameters<typeof HomeClient>[0]["initialData"]}
        initialUid={user.uid}
      />
    );
  } catch (err) {
    console.error("home SSR load failed:", err);
    // Client will recover via /api/home after auth.
    return <HomeClient initialData={null} initialUid={user.uid} />;
  }
}
