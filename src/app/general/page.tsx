import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import {
  MicrophoneStage,
  Newspaper,
  Cards,
  PenNib,
  Microphone,
  ArrowRight,
} from "@phosphor-icons/react/dist/ssr";

export const metadata: Metadata = {
  title: "General English — Imora",
  description:
    "Everyday English on Imora: real podcast audio, graded articles and vocabulary decks — no exam required.",
};

const LIVE = [
  {
    href: "/podcast",
    icon: MicrophoneStage,
    title: "Podcast Room",
    body: "Real BBC episodes with synced transcripts, karaoke timings and vocabulary pulled from what you just heard.",
  },
  {
    href: "/articles",
    icon: Newspaper,
    title: "Articles",
    body: "Short reads with the hard words glossed inline, so you finish the piece instead of stopping at every third sentence.",
  },
  {
    href: "/vocabulary",
    icon: Cards,
    title: "Vocabulary",
    body: "Spaced-repetition decks. Useful for a band score, but built around words worth knowing either way.",
  },
];

const COMING = [
  {
    icon: PenNib,
    title: "Grammar",
    body: "Targeted practice on the structures that actually cause errors, not a grammar reference nobody reads.",
  },
  {
    icon: Microphone,
    title: "Speaking Club",
    body: "Prompts and recorded practice aimed at fluency rather than at an examiner's band descriptors.",
  },
];

export default function GeneralEnglishPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />

      <div className="relative mx-auto w-full max-w-5xl px-4 pb-16 pt-6 md:px-6 md:pt-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 -z-10 h-[280px]"
          style={{
            background:
              "radial-gradient(60% 100% at 50% 0%, rgba(46,204,113,0.14), transparent 70%)",
          }}
        />

        <h1 className="text-3xl font-black tracking-tight md:text-4xl">
          General English
        </h1>
        <p className="mt-2 max-w-2xl text-base font-semibold text-muted md:text-lg">
          Everyday English — listening, reading and words you actually use.
        </p>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-foreground/80">
          Not everyone studying English is sitting an exam. This track collects
          the parts of Imora that were never really about IELTS — real audio,
          real articles, real words — without a band score attached to any of
          them. Everything here is also available while you prepare for IELTS.
        </p>

        <h2 className="mt-10 text-[11px] font-black uppercase tracking-[0.14em] text-muted">
          Start now
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {LIVE.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="surface group p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40"
              >
                <Icon size={24} weight="duotone" className="text-primary" />
                <h3 className="mt-3 flex items-center gap-1.5 text-[15px] font-bold">
                  {item.title}
                  <ArrowRight
                    size={14}
                    weight="bold"
                    className="text-muted transition-transform group-hover:translate-x-0.5"
                  />
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {item.body}
                </p>
              </Link>
            );
          })}
        </div>

        <h2 className="mt-10 text-[11px] font-black uppercase tracking-[0.14em] text-muted">
          Coming next
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {COMING.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="surface p-5 opacity-80">
                <div className="flex items-center gap-2.5">
                  <Icon size={22} weight="duotone" className="text-muted" />
                  <h3 className="text-[15px] font-bold">{item.title}</h3>
                  <span className="tag ml-auto !text-[9px] uppercase text-amber-600">
                    Soon
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
