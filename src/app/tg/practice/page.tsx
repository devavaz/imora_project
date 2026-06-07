"use client";

import { useRouter } from "next/navigation";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import { Target, ArrowRight } from "@phosphor-icons/react";

// IELTS practice in the Telegram mini-app is being rebuilt on top of the new
// Listening / Reading / Writing / Speaking shells. Until those land here, point
// users at the full web experience.
export default function TgPractice() {
  const router = useRouter();
  useTelegramNav({ backPath: "/tg" });

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Target size={30} weight="duotone" />
      </div>
      <h1 className="mt-5 text-xl font-black text-foreground">IELTS Practice</h1>
      <p className="mt-2 max-w-xs text-sm text-muted">
        Listening, Reading, Writing and Speaking practice is coming to Telegram soon.
        Open the full app to start a timed test now.
      </p>
      <button
        onClick={() => router.push("/tests")}
        className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-3 font-bold text-white transition-transform active:translate-y-px"
      >
        Go to Tests <ArrowRight size={16} weight="bold" />
      </button>
    </div>
  );
}
