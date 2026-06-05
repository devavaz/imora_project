/**
 * Single source of truth for daily challenges.
 * All API routes must import from here to stay consistent.
 */

export interface Challenge {
  id: string;
  type: "solve" | "lesson";
  goal: number;
  title: string;
  desc: string;
  icon: string;
  color: string;
  bg: string;
  xp: number;
}

export const CHALLENGES_BANK: Challenge[] = [
  { id: "c_solve_3",   type: "solve",  goal: 3,  title: "Solve 3 practice problems",  desc: "Build consistent habits",   icon: "MathOperations", color: "text-primary",     bg: "bg-primary/8",     xp: 15  },
  { id: "c_solve_5",   type: "solve",  goal: 5,  title: "Solve 5 practice problems",  desc: "Warm up your brain",        icon: "MathOperations", color: "text-blue-500",   bg: "bg-blue-500/8",   xp: 30  },
  { id: "c_solve_7",   type: "solve",  goal: 7,  title: "Solve 7 practice problems",  desc: "Steady progress",           icon: "MathOperations", color: "text-primary",     bg: "bg-primary/8",     xp: 35  },
  { id: "c_solve_10",  type: "solve",  goal: 10, title: "Solve 10 practice problems", desc: "Double down on practice",   icon: "MathOperations", color: "text-amber-500",  bg: "bg-amber-500/8",  xp: 50  },
  { id: "c_solve_15",  type: "solve",  goal: 15, title: "Solve 15 practice problems", desc: "Push your limits",          icon: "MathOperations", color: "text-violet-500", bg: "bg-violet-500/8", xp: 75  },
  { id: "c_solve_20",  type: "solve",  goal: 20, title: "Solve 20 practice problems", desc: "Math marathon",             icon: "MathOperations", color: "text-coral",       bg: "bg-coral/8",       xp: 100 },
  { id: "c_lesson_1",  type: "lesson", goal: 1,  title: "Complete 1 lesson",          desc: "Learn a new concept",       icon: "BookOpen",       color: "text-violet-500", bg: "bg-violet-500/8", xp: 25  },
  { id: "c_lesson_2",  type: "lesson", goal: 2,  title: "Complete 2 lessons",         desc: "Accelerated learning",      icon: "BookOpen",       color: "text-blue-500",   bg: "bg-blue-500/8",   xp: 50  },
  { id: "c_lesson_3",  type: "lesson", goal: 3,  title: "Complete 3 lessons",         desc: "Master the curriculum",     icon: "BookOpen",       color: "text-amber-500",  bg: "bg-amber-500/8",  xp: 100 },
  { id: "c_lesson_4",  type: "lesson", goal: 4,  title: "Complete 4 lessons",         desc: "Speedrunner",               icon: "BookOpen",       color: "text-coral",       bg: "bg-coral/8",       xp: 150 },
  { id: "c_lesson_7",  type: "lesson", goal: 7,  title: "Complete 7 lessons",         desc: "On a roll",                 icon: "BookOpen",       color: "text-amber-500",  bg: "bg-amber-500/8",  xp: 175 },
  { id: "c_lesson_10", type: "lesson", goal: 10, title: "Complete 10 lessons",        desc: "Lesson legend",             icon: "BookOpen",       color: "text-violet-500", bg: "bg-violet-500/8", xp: 200 },
];

// Two challenges fixed every day + one rotating slot (date-hash based)
const FIXED_IDS = ["c_solve_5", "c_lesson_3"];

export function getDailyChallenges(dateStr: string): Challenge[] {
  const fixed = FIXED_IDS.map((id) => CHALLENGES_BANK.find((c) => c.id === id)!);
  const pool = CHALLENGES_BANK.filter((c) => !FIXED_IDS.includes(c.id));
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (Math.imul(31, hash) + dateStr.charCodeAt(i)) | 0;
  }
  const rotating = pool[Math.abs(hash) % pool.length];
  return [...fixed, rotating];
}

// Firestore storage constants — all routes must use these to avoid split-brain
export const CHALLENGE_COLLECTION = "dailyChallenges" as const;
export const CHALLENGE_FIELD = "completedTaskIds" as const;
