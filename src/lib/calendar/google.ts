import { google } from "googleapis";
import { calendarRedirectUri } from "./oauth-state";
import {
  clearCalendarTokens,
  loadCalendarTokens,
  mergeCalendarTokens,
  type CalendarTokens,
} from "./tokens";

/**
 * The only scope the sync needs: create and manage events. Deliberately not
 * `.../auth/calendar`, which would also grant read access to every event in
 * every calendar the user owns. Widening this later invalidates existing
 * grants — users would have to reconnect to pick the new scope up.
 */
export const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"];

/**
 * The OAuth client type is derived from `google.auth.OAuth2` rather than
 * imported from `google-auth-library`. Two copies of that package are
 * installed — the hoisted one and googleapis-common's nested one — and their
 * `OAuth2Client` classes are structurally incompatible over a private field,
 * so importing the wrong one fails to typecheck against `google.calendar()`.
 */
export type CalendarOAuthClient = InstanceType<typeof google.auth.OAuth2>;

export function isCalendarConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getGoogleOAuthClient(redirectUri: string = calendarRedirectUri()) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET environment variables.");
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

/**
 * Thrown when the stored grant is gone — revoked in the user's Google account,
 * expired after inactivity, or encrypted under a rotated key. Callers turn this
 * into a `needsAuth` response so the UI can re-run consent instead of showing a
 * generic failure.
 */
export class CalendarAuthError extends Error {
  constructor(message = "Google Calendar authorization is no longer valid") {
    super(message);
    this.name = "CalendarAuthError";
  }
}

/**
 * Google reports a dead grant as a 400/401 carrying `invalid_grant`. Anything
 * else (rate limits, 5xx, network) must stay a normal error so we do not throw
 * away a working refresh token over a transient blip.
 */
export function isInvalidGrant(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as {
    message?: string;
    response?: { status?: number; data?: { error?: string } };
  };
  const status = e.response?.status;
  if (status !== 400 && status !== 401) return false;
  const code = e.response?.data?.error;
  if (code === "invalid_grant" || code === "unauthorized_client") return true;
  return typeof e.message === "string" && e.message.includes("invalid_grant");
}

/**
 * An OAuth client loaded with the user's stored credentials.
 *
 * googleapis refreshes the access token on demand, but the refreshed value only
 * lives in memory unless we catch the `tokens` event — without this every
 * request paid for a fresh refresh round trip, and Google rate-limits those.
 * The listener merges rather than overwrites, because refresh responses carry
 * no `refresh_token`.
 */
export async function getAuthorizedClient(uid: string): Promise<CalendarOAuthClient> {
  const tokens = await loadCalendarTokens(uid);
  if (!tokens || (!tokens.refresh_token && !tokens.access_token)) {
    throw new CalendarAuthError("Google Calendar is not connected");
  }

  const client = getGoogleOAuthClient();
  client.setCredentials(tokens as Parameters<CalendarOAuthClient["setCredentials"]>[0]);

  client.on("tokens", (fresh) => {
    // Fire-and-forget: a persistence failure must not fail the user's sync.
    mergeCalendarTokens(uid, fresh as CalendarTokens).catch((e) =>
      console.error("[calendar] could not persist refreshed tokens:", e),
    );
  });

  return client;
}

/**
 * Run `fn` with the user's client, converting a dead grant into
 * `CalendarAuthError` and dropping the useless tokens on the way out.
 */
export async function withCalendarAuth<T>(
  uid: string,
  fn: (client: CalendarOAuthClient) => Promise<T>,
): Promise<T> {
  const client = await getAuthorizedClient(uid);
  try {
    return await fn(client);
  } catch (err) {
    if (isInvalidGrant(err)) {
      await clearCalendarTokens(uid).catch(() => {});
      throw new CalendarAuthError();
    }
    throw err;
  }
}
