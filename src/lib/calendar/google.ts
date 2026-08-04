import { google } from "googleapis";

export function getGoogleOAuthClient(origin: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  
  if (!clientId || !clientSecret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET environment variables.");
  }

  // The callback URL must exactly match what is registered in the Google Cloud Console.
  const redirectUri = `${origin}/api/calendar/callback`;
  
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}
