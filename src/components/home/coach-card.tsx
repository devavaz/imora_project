"use client";

import { ChatCircleText } from "@phosphor-icons/react";
import type { StatCardMode } from "@/components/home/StatHoverCard";
import StatHoverCard from "@/components/home/StatHoverCard";

/**
 * A deliberately static preview of the future personal coach.
 *
 * Keep this in the stat rail so students can see what is coming, but do not
 * fetch notes or expose any coach actions until the feature is ready.
 */
export default function CoachStat({
  openId,
  openMode,
  onOpen,
  onClose,
}: {
  uid: string | null;
  openId: string | null;
  openMode: StatCardMode;
  onOpen: (id: string, mode: StatCardMode) => void;
  onClose: (id: string) => void;
}) {
  return (
    <>
      <StatHoverCard
        id="coach"
        label="Coach — coming soon"
        openId={openId}
        openMode={openMode}
        onOpen={onOpen}
        onClose={onClose}
        card={
          <div className="bg-gradient-to-br from-sky-50 to-transparent px-4 py-4">
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-500">
                <ChatCircleText size={18} weight="fill" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-600">
                  Coach
                </p>
                <p className="mt-1 text-[13px] font-semibold leading-relaxed text-foreground">
                  Your personal coach is coming soon.
                </p>
              </div>
            </div>
          </div>
        }
      >
        <ChatCircleText size={14} weight="fill" className="text-sky-500 max-md:size-[16px]" />
        <span className="text-xs font-bold text-foreground max-md:hidden">Coach</span>
      </StatHoverCard>
      <div className="h-5 w-px shrink-0 bg-border" />
    </>
  );
}
