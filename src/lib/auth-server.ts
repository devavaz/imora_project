import { adminAuth } from "@/lib/firebase/admin";
import { cookies } from "next/headers";

/**
 * Validates the __session cookie and returns the decoded Firebase user.
 * Designed to be used in Server Components and API Routes.
 */
export async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  
  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    return decodedClaims;
  } catch (error) {
    return null;
  }
}
