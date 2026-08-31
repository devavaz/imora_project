import type { Metadata } from "next";

import { SpeedClient } from "./speed-client";

export const metadata: Metadata = {
  title: "Speed Round — IELTS Vocabulary Practice",
  description:
    "Sixty seconds, one definition at a time. Train the instant recall that keeps a word usable under exam pressure.",
  alternates: { canonical: "https://imora.uz/vocabulary/speed" },
};

export default function SpeedPage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return <SpeedClient />;
}
