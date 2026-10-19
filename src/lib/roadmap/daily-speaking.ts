import "server-only";

import { examinerRoomContent, ROOM_TURNS } from "@/data/drills/productive/examiner-room";
import type { ExaminerRoomContent, RoomTurn } from "@/data/drills/productive/examiner-lines";

/**
 * The Speaking step of the daily Challenge: which Speaking-room turn a day
 * asks.
 *
 * One topic a day, in the order the room's turns are authored, round again
 * when the road is longer than the corpus — the same shape as the Words step
 * (`daily-words.ts`). The run itself is the Speaking room (`examiner-room.tsx`)
 * with that one turn (`oneTopic`).
 *
 * What goes over the wire is only that day's turn — its question, model
 * answer and rendered clip — and the examiner's clips for the lines she says
 * on it. The model answers are Pro content, and the step used to import the
 * whole corpus into its client chunk; `GET /api/roadmap/daily-speaking` now
 * answers behind `canUseProFeature()`, one turn at a time.
 */
export interface DailySpeaking extends ExaminerRoomContent {
  day: number;
}

export function speakingTurnForDay(day: number): RoomTurn {
  const d = Math.max(1, Math.floor(day));
  return ROOM_TURNS[(d - 1) % ROOM_TURNS.length]!;
}

export function getDailySpeaking(day: number): DailySpeaking {
  return { day, ...examinerRoomContent([speakingTurnForDay(day)]) };
}
