/**
 * Firebase Auth error codes, in words a reader can act on.
 *
 * Pure and dependency-free: it lived inside `AuthModal` while that was the
 * only surface signing anyone in, and moved here when `/login` grew its own
 * Google button — importing the modal for one `switch` would have pulled its
 * whole 700-line tree, and email verification with it, into the sign-in page.
 *
 * Every branch names the fix rather than the fault, because the reader cannot
 * do anything with a code and can do something about a blocked pop-up.
 */
export function friendlyAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    case "auth/unauthorized-continue-uri":
    case "auth/unauthorized-domain":
      return "Google sign-in isn’t available on this domain. Use email or Telegram.";
    case "auth/internal-error":
      return "Google sign-in failed to start. Try again, disable strict tracking blockers for this site, or use email sign-in.";
    case "auth/popup-blocked":
      return "Pop-up was blocked. Allow pop-ups for this site, or try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}
