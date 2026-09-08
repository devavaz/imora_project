/**
 * Invite code shape. Pure — no imports.
 *
 * A code is read aloud in a Telegram voice note and typed back in by someone
 * who has never seen it written, so the alphabet drops every glyph pair that
 * survives that trip badly: `0`/`O`, `1`/`I`/`L`. What is left is 31 symbols;
 * six of them is 887 million codes, which makes a collision a retry rather
 * than a design problem, and guessing one useless (a hit costs the guesser a
 * trial they could have had by asking a friend).
 *
 * Deliberately *not* derived from the uid. A code that is a function of the
 * account id cannot be rotated when someone posts theirs somewhere they
 * regret, and it leaks the id it was derived from.
 */

export const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const INVITE_CODE_LENGTH = 6;

const CODE_RE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

/**
 * Turn whatever the reader actually pasted into a code.
 *
 * Three real inputs, the same three the teacher-code box beside it already
 * gets: the bare code, the code with the whole share link still around it,
 * and the code typed back from a screenshot. The link case is unwrapped
 * *first* — a
 * naive "strip everything that is not an alphabet character" turns
 * `https://imora.uz/?invite=ABC234` into `HTTPSI`, a valid-looking code that
 * belongs to nobody.
 *
 * Nothing is folded onto anything. `O`, `0`, `I`, `L` and `1` are absent from
 * the alphabet precisely so that no code contains them, which means a typed
 * `O` is not an ambiguous `0` — it is a character no code has ever had, and
 * dropping it is what lets `ABCO234` still resolve to `ABC234`.
 */
export function normalizeInviteCode(raw: string | null | undefined): string {
  if (!raw) return "";
  let text = String(raw).trim();

  // A pasted share link: take the parameter, not the URL around it.
  const param = /[?&]invite=([^&#\s]+)/i.exec(text);
  if (param) text = param[1];

  const kept = text
    .toUpperCase()
    .split("")
    .filter((ch) => INVITE_ALPHABET.includes(ch))
    .join("");

  return kept.slice(0, INVITE_CODE_LENGTH);
}

export function isValidInviteCode(code: string): boolean {
  return CODE_RE.test(code);
}

/**
 * One random code. `rand` is injectable so tests are deterministic and the
 * server can pass a CSPRNG.
 */
export function makeInviteCode(rand: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    out += INVITE_ALPHABET[Math.floor(rand() * INVITE_ALPHABET.length)];
  }
  return out;
}

/** The link an inviter shares. `origin` has no trailing slash. */
export function inviteShareUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, "")}/?invite=${encodeURIComponent(code)}`;
}
