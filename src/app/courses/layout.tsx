import type { Metadata } from "next";
import { Archivo_Narrow, EB_Garamond, IBM_Plex_Mono } from "next/font/google";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
/**
 * The cover faces, scoped to this route the way the exam layout scopes its own
 * display and reading faces. Nothing outside /courses pays for them.
 *
 * Three families, because three is what the shelf actually needs: an old-style
 * serif for the covers whose artwork is historical (an anatomical atlas, a
 * gilt-tooled binding, a Venetian treatise, an Ordnance Survey sheet), a
 * condensed grotesque for the ones built on it (a Blue Note sleeve, a Futurist
 * poster), and a mono for the technical monograph. The modern covers keep the
 * app's own Geist — a Swiss 1959 cover and a De Stijl one are *why* a neutral
 * grotesque exists.
 *
 * Weights are pinned to the ones the covers set rather than left to the
 * variable default, and `latin-ext` is on because the Uzbek titles need it —
 * they happen to spell `o'` with an ASCII apostrophe today, but the subset is
 * one flag and a re-orthography is not.
 */
const garamond = EB_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  variable: "--font-cover-serif",
  display: "swap",
});

const archivo = Archivo_Narrow({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700"],
  variable: "--font-cover-narrow",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["500"],
  variable: "--font-cover-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "IELTS Lessons — Structured Courses for All Skills",
  description:
    "Step-by-step IELTS lessons covering Listening, Reading, Writing, and Speaking. Learn strategies, practise with examples, and build your band score systematically.",
  alternates: { canonical: `${SITE_URL}/courses` },
  openGraph: {
    images: ogImages,
    title: "IELTS Lessons — Structured Courses | Imora",
    description:
      "Structured IELTS courses for all four skills. Clear explanations, worked examples, and progressive practice to take you from beginner to Band 7+.",
    url: `${SITE_URL}/courses`,
  },
};

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${garamond.variable} ${archivo.variable} ${plexMono.variable}`}>
      {children}
    </div>
  );
}
