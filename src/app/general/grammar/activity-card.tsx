"use client";

import {
  BookOpenText,
  Cards,
  Check,
  Lock,
  PencilSimpleLine,
  SpeakerHigh,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import type { ActivityKind } from "@/lib/english-course/types";

const ICON_MAP: Record<ActivityKind, PhIcon> = {
  flashcards: Cards,
  pronunciation: SpeakerHigh,
  dictation: PencilSimpleLine,
  comprehension: BookOpenText,
};

export default function ActivityCard({
  kind,
  title,
  step,
  done,
  locked,
  onOpen,
}: {
  kind: ActivityKind;
  title: string;
  step: number;
  done: boolean;
  locked: boolean;
  onOpen: () => void;
}) {
  const Icon = ICON_MAP[kind];

  return (
    <button
      type="button"
      disabled={locked}
      onClick={onOpen}
      className={`group flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left ring-1 transition-all ${
        done
          ? "bg-primary/[0.04] ring-primary/20"
          : locked
            ? "cursor-not-allowed bg-surface/50 ring-border/40 opacity-60"
            : "bg-white ring-border hover:ring-primary/30 hover:shadow-sm active:scale-[0.99]"
      }`}
    >
      {/* Step badge */}
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold transition-colors ${
          done
            ? "bg-primary text-white"
            : locked
              ? "bg-surface text-muted/50"
              : "bg-surface text-muted group-hover:bg-primary/10 group-hover:text-primary"
        }`}
      >
        {done ? <Check size={16} weight="bold" /> : locked ? <Lock size={14} weight="bold" /> : step}
      </span>

      {/* Icon + title */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Icon
          size={20}
          weight={done ? "fill" : "duotone"}
          className={done ? "text-primary" : "text-muted"}
        />
        <span
          className={`text-[15px] font-semibold ${
            done ? "text-foreground" : locked ? "text-muted" : "text-foreground/85"
          }`}
        >
          {title}
        </span>
      </div>

      {/* Done indicator */}
      {done && (
        <span className="text-[12px] font-semibold text-primary">Done</span>
      )}
    </button>
  );
}
