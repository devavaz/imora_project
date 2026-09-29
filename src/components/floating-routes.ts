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
  "/drills/",
  "/roadmap",
];
