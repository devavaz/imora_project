import type { Metadata } from "next";

import { ogImages } from "@/lib/og";
import { CARD_COUNT } from "@/lib/kasb/quiz-core";

import { QuizClient } from "./quiz-client";
import { SITE_URL } from "@/lib/seo";
import "./quiz.css";

const SITE = SITE_URL;
const TITLE = "Qaysi kasb senga mos? — 3 daqiqalik test";
/**
 * Counted from the deck, not typed. This promised "seventeen questions, two
 * minutes" while the deck held twenty-eight cards — the same drift the blurb
 * in `quiz-client.tsx` was rebuilt to avoid, in the one copy of the sentence
 * that search indexes and a forwarded link previews.
 */
const DESCRIPTION =
  `${CARD_COUNT} ta savol, uch daqiqa. 823 ta ishdan senga eng yaqin oltitasi: ` +
  "kuning qanday oʻtadi, diplom kerakmi, qancha toʻlanadi va qayerdan ishlash " +
  "mumkin. Bepul, roʻyxatdan oʻtmasdan.";

/**
 * The quiz page.
 *
 * A static shell with the whole deck in one client component. That split is
 * deliberate and load-bearing: this is an acquisition page — it is shared into
 * Telegram groups and indexed — so the first paint has to be a cached document,
 * not a function invocation. Nothing here reads a cookie, a session or a search
 * param on the server (the answer code is read from `window.location` in the
 * client, which is what keeps this route static), and the corpus stays behind
 * `GET /api/kasb/quiz`, one fetch at the very end.
 *
 * No `PageShell` and no `Navbar` of its own: the quiz runs on the drill board,
 * and `BoardShell` brings both — see `quiz-client.tsx`.
 *
 * Metadata is Uzbek at both languages, like `/job`: it is what search indexes
 * and what a forwarded link previews, and a device-local toggle cannot move it.
 */
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/job/test` },
  openGraph: {
    images: ogImages,
    title: `${TITLE} | Imora`,
    description: DESCRIPTION,
    url: `${SITE}/job/test`,
  },
};

export default function KasbQuizPage() {
  return <QuizClient />;
}
