/**
 * Routes where the floating launchers (feedback, day planner) would obstruct
 * the UI — fullscreen exams, drills, and the Roadmap's lesson player, which
 * puts its own path-rail button exactly where they sit.
 */
export const FLOATING_HIDDEN_ROUTES = [
  "/tests/listening",
  "/tests/reading",
  "/tests/writing",
  "/tests/speaking",
  // The full mock runs the same exam shells back to back.
  "/tests/mock",
  // A mini test is one passage in the exam shell; the trailing slash keeps the
  // launchers on the `/mini-tests` list itself. Without this they sat on top
  // of the shell's Next and Submit buttons.
  "/mini-tests/",
  "/drills/",
  "/roadmap",
];
