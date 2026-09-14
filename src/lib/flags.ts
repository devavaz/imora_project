// Feature flags. Default off → safe.
//
// Override at runtime with `NEXT_PUBLIC_FLAG_<NAME>=true` in .env.local
// (or in your deploy env). Killing a flag does not require a redeploy if
// you can flip the env var on your hosting platform.

function flag(name: string, fallback = false): boolean {
  const env = process.env[`NEXT_PUBLIC_FLAG_${name}`];
  if (env === "true") return true;
  if (env === "false") return false;
  return fallback;
}

export const FLAGS = {
  /** Beta-tester feedback button rendered globally. */
  feedbackWidget: flag("FEEDBACK_WIDGET", true),

  /** "How this app works" video launcher rendered globally. */
  howToUseVideo: flag("HOW_TO_USE_VIDEO", true),

  /** Weekly Arena tab in the practice ecosystem. */
  weeklyArena: flag("WEEKLY_ARENA", true),

  /** AI-generated practice sets ("source=ai" in /practice/questions/practice). */
  aiPracticeSets: flag("AI_PRACTICE_SETS", false),

  /** Show the dev/credits banner under the navbar. */
  devBanner: flag("DEV_BANNER", false),
} as const;

export type FlagName = keyof typeof FLAGS;
