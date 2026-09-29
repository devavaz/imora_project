"use client";

import { useSearchParams } from "next/navigation";

import { ProExamGate } from "@/components/ProExamGate";
import { packKey } from "@/lib/pro/access";

import { SpeakingExam } from "./speaking-exam";

/**
 * Client half of the static speaking page. `?book=&test=` only names the pack
 * the session is recorded against — the cue cards come from the shared bank
 * (`/api/speaking/cues`), not from the pack — so the paid-pack gate is the
 * same `ProExamGate` paywall every other exam page shows, decided here from
 * the query instead of from a per-request server render.
 */
export function SpeakingExamFromQuery({ freePacks }: { freePacks: string[] }) {
  const sp = useSearchParams();
  const book = sp.get("book");
  const testNumber = Number(sp.get("test"));
  const pack =
    book && Number.isFinite(testNumber) && testNumber >= 1 ? packKey(book, testNumber) : null;

  // No pack, a free pack, or development (where `canAccessTestPack` let
  // every pack through): open, exactly as the server page rendered it.
  if (!pack || freePacks.includes(pack) || process.env.NODE_ENV === "development") {
    return <SpeakingExam />;
  }
  return (
    <ProExamGate isFreeContent={false} skillLabel="Speaking test">
      <SpeakingExam />
    </ProExamGate>
  );
}
