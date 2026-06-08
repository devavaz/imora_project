"use client";

import { useCallback, useRef } from "react";
import { toast } from "@/lib/toast";
import { useAuth } from "@/context/AuthContext";

const getNow = () => Date.now();

async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<void> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return;
      // 401/403 means the session cookie isn't ready (or the user isn't signed in).
      // That's not a connection problem and retrying won't help — bail silently.
      if (res.status === 401 || res.status === 403) return;
    } catch {
      // network error — fall through to retry
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    } else {
      toast.error("Progress not saved. Check your connection.", { id: "progress-save-error" });
    }
  }
}

/**
 * Hook to save question progress and practice sessions to Firebase.
 * Batches individual question saves and flushes a session summary on finish.
 */
export function useProgressSaver() {
  const { user, sessionSyncing } = useAuth();
  const sessionStart = useRef<number | null>(null);

  /** Save a single question answer */
  const saveQuestion = useCallback(
    (data: {
      question_id: string | number;
      topic: string;
      subTopic: string;
      correct: boolean;
      time_spent_seconds: number;
      difficulty: string;
    }) => {
      if (!user || sessionSyncing) return;

      fetchWithRetry("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_id: String(data.question_id),
          topic: data.topic,
          subTopic: data.subTopic,
          correct: data.correct,
          time_spent_seconds: data.time_spent_seconds,
          difficulty: data.difficulty,
        }),
      });
    },
    [user, sessionSyncing]
  );

  /** Save a full practice session summary (call when user finishes) */
  const saveSession = useCallback(
    (data: { mode: string; topic: string; total_questions: number; correct_count: number }) => {
      if (!user || sessionSyncing) return;

      if (sessionStart.current === null) {
        sessionStart.current = getNow();
      }
      const elapsed = Math.round((getNow() - sessionStart.current) / 1000);

      fetchWithRetry("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          time_spent_seconds: elapsed,
        }),
      });

      sessionStart.current = getNow();
    },
    [user, sessionSyncing]
  );

  return { saveQuestion, saveSession };
}
