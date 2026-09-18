/**
 * Share-link tokens. Pure — no imports.
 *
 * A token is **not** an invite code and must not borrow its shape. An invite
 * code is six characters because it is read aloud in a voice note and typed
 * back; six characters out of a 31-symbol alphabet is 887 million, which is
 * fine for a code whose worst case is a stranger claiming one free trial.
 *
 * A share token guards something else: the result card of a named learner.
 * Enumerating short tokens would walk other people's cards — their name, their
 * band, the paper they sat — so the only property that matters here is that
 * the space cannot be swept. 14 characters of the same 31-symbol alphabet is
 * about 69 bits; at a million guesses a second it is some ten million years,
 * and the rate limit on the public page makes even that theoretical.
 *
 * The alphabet is shared with invite codes for a duller reason: these tokens
 * end up in Telegram messages, which linkify greedily and truncate on
 * punctuation, so the safest thing to put in a URL segment is letters and
 * digits with no lookalike pairs to mistype when someone retypes one off a
 * screenshot.
 */

/** No `0`/`O`, no `1`/`I`/`L` — 31 symbols. */
export const SHARE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const SHARE_TOKEN_LENGTH = 14;

const TOKEN_RE = new RegExp(`^[${SHARE_ALPHABET}]{${SHARE_TOKEN_LENGTH}}$`);

/**
 * Validate a token off the URL before it reaches the database.
 *
 * The route reads `/s/[token]` straight into a document id, so this is the
 * boundary that keeps a path segment from becoming a lookup for anything but
 * a well-formed token.
 */
export function isValidShareToken(token: string | null | undefined): boolean {
  return typeof token === "string" && TOKEN_RE.test(token);
}

/**
 * Normalise a token a reader pasted back.
 *
 * Case only. Nothing is folded onto anything else: `O`, `I` and `L` are absent
 * from the alphabet precisely so that no token contains them, so an uppercase
 * `O` is not an ambiguous zero, it is a character no token has ever had.
 */
export function normalizeShareToken(raw: string | null | undefined): string {
  if (!raw) return "";
  const text = String(raw).trim();
  // A pasted share URL: take the last path segment, not the URL around it.
  const fromUrl = /\/s\/([^/?#\s]+)/.exec(text);
  return (fromUrl ? fromUrl[1] : text).toUpperCase().slice(0, SHARE_TOKEN_LENGTH);
}

/**
 * One random token. `rand` is injectable so tests are deterministic and the
 * server can pass a CSPRNG — `Math.random` is not a source to mint an
 * unguessable identifier from, and the default here exists for tests only.
 */
export function makeShareToken(rand: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < SHARE_TOKEN_LENGTH; i++) {
    out += SHARE_ALPHABET[Math.floor(rand() * SHARE_ALPHABET.length)];
  }
  return out;
}

/** The link a learner shares. `origin` may carry a trailing slash. */
export function shareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/s/${token}`;
}
