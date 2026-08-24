"use client";

// Provenance modal — "why should you believe this lesson?"
//
// Evidence-grounded courses (the Uzbek `aniq-fikrlash` course first) make a
// strong claim: every finding is answerable to a real study, and contested ones
// are taught as contested. A claim like that has to be inspectable, or it is
// just a nicer kind of marketing. This is the button that lets a reader check —
// it states how the lesson was built, what the pipeline refuses to claim, and
// the actual sources behind the lesson they are reading.
//
// The lesson body itself stays free of citations (see AGENT.md → Rules): a
// "Sources" footer breaks the reading voice, and models asked to write
// references inline invent them. The citations here come from the research
// dossier the lesson was written from, with every title verified against it.

import { Dialog } from "@base-ui/react/dialog";
import { BookOpen, ShieldCheck, X } from "@phosphor-icons/react";
import type { LessonSource } from "@/data/courses/sources";

type Lang = "uz" | "en";

const COPY: Record<Lang, {
  button: string;
  title: string;
  intro: string;
  how: string;
  steps: { head: string; body: string }[];
  limitsHead: string;
  limits: string[];
  sourcesHead: string;
  sourcesNote: string;
}> = {
  uz: {
    button: "Manbalar",
    title: "Bu dars qanday tayyorlangan",
    intro:
      "Bu kursdagi har bir dars bitta mavzu bo'yicha maxsus yig'ilgan dalillar hujjatiga tayanadi — xotiradan emas, birlamchi manbalardan.",
    how: "Tayyorlash bosqichlari",
    steps: [
      {
        head: "Birlamchi manbalardan tadqiqot",
        body: "Har bir dars uchun asl maqolalar, ilmiy jurnallar, meta-tahlillar va takrorlash hisobotlari asosida alohida dalillar hujjati tuziladi.",
      },
      {
        head: "Har bir raqam manbaga bog'lanadi",
        body: "Hujjatda manbasi ko'rsatilmagan raqam darsga umuman tushmaydi. Tasdiqlab bo'lmagan da'volar alohida ro'yxatga olinadi va ishlatilmaydi.",
      },
      {
        head: "Takrorlanish holati aytiladi",
        body: "Tadqiqot keyinchalik tasdiqlanganmi, ta'siri kichrayganmi yoki umuman takrorlanmaganmi — shu holat darsning o'zida ochiq aytiladi. Bahsli natija bahsli sifatida beriladi.",
      },
      {
        head: "Mustaqil faktcheck",
        body: "Dars yozilgandan so'ng xuddi shu dalillar asosida qayta tekshiriladi: faktik xatolar tuzatiladi, uslub va tuzilish o'zgartirilmaydi.",
      },
      {
        head: "Avtomatik tekshiruvlar",
        body: "Tadqiqotga bog'langan har bir raqam dalillar hujjatidan qidiriladi, manba sarlavhalari esa hujjat matniga solishtiriladi.",
      },
    ],
    limitsHead: "Nimani va'da qilmaymiz",
    limits: [
      "Ta'sir ko'lami (effect size) tadqiqot guruhlarini tavsiflaydi, bitta o'quvchini emas.",
      "Hech bir dars sizga muayyan IELTS ballini kafolatlamaydi va xom ball bilan band o'rtasida qat'iy jadval bermaydi.",
      "Darslar sun'iy intellekt yordamida shu manbalar asosida yoziladi, so'ng avtomatik va qo'lda tekshiruvdan o'tadi. Xato topsangiz, bizga yozing — tuzatamiz.",
    ],
    sourcesHead: "Shu darsning manbalari",
    sourcesNote:
      "Quyidagi ishlar aynan shu darsni yozishda ishlatilgan. Ular darsning o'zida havola sifatida ko'rsatilmaydi.",
  },
  en: {
    button: "Sources",
    title: "How this lesson was made",
    intro:
      "Every lesson in this course is written from an evidence dossier compiled for that one topic — from primary sources, not from memory.",
    how: "How it is built",
    steps: [
      {
        head: "Researched from primary sources",
        body: "Each lesson gets its own dossier, compiled from the original papers, journals, meta-analyses and replication reports.",
      },
      {
        head: "Every number traces to a source",
        body: "A figure with no source in the dossier does not reach the lesson. Claims that could not be verified are listed separately and left out.",
      },
      {
        head: "Replication status is stated",
        body: "Whether a finding held up, shrank, or failed to replicate is said in the lesson itself. Contested results are taught as contested.",
      },
      {
        head: "Independent fact-check",
        body: "After writing, each lesson is re-read against the same evidence base. Factual errors are corrected; wording and structure are left alone.",
      },
      {
        head: "Automated checks",
        body: "Every number attached to a study is traced back to the dossier, and each source title is verified against the dossier text.",
      },
    ],
    limitsHead: "What we do not claim",
    limits: [
      "Effect sizes describe research groups, not any one learner.",
      "No lesson guarantees a band score, and none states a fixed raw-score-to-band table.",
      "Lessons are written with AI assistance from the sources below, then checked automatically and by hand. If you find an error, tell us and we will fix it.",
    ],
    sourcesHead: "Sources for this lesson",
    sourcesNote:
      "These works were used to write this specific lesson. They are deliberately not cited inline in the prose.",
  },
};

function formatSource(s: LessonSource) {
  const bits = [s.authors, s.year ? `(${s.year})` : ""].filter(Boolean).join(" ");
  return { lead: bits, title: s.title, venue: s.venue };
}

export default function LessonProvenance({
  sources,
  lang = "en",
}: {
  sources: LessonSource[];
  lang?: Lang;
}) {
  const t = COPY[lang];

  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="inline-flex flex-none items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-600/20 transition-colors hover:bg-emerald-500/15 dark:text-emerald-400"
        title={t.title}
      >
        <ShieldCheck size={13} weight="fill" />
        {t.button}
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-md duration-300 animate-in fade-in" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl bg-background shadow-2xl outline-none duration-300 animate-in fade-in zoom-in-95 max-md:rounded-2xl">
          <Dialog.Close className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-background text-muted ring-1 ring-black/[0.05] transition-colors hover:text-foreground">
            <X size={15} weight="bold" />
          </Dialog.Close>

          <div className="overflow-y-auto p-6 max-md:p-4">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={18} weight="fill" />
              <span className="text-[11px] font-black uppercase tracking-wider">
                {t.button}
              </span>
            </div>
            <Dialog.Title className="mt-2 text-xl font-semibold tracking-tight text-foreground">
              {t.title}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted">
              {t.intro}
            </Dialog.Description>

            <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
              {t.how}
            </h3>
            <ol className="mt-3 space-y-3">
              {t.steps.map((step, i) => (
                <li key={step.head} className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-emerald-500/10 text-[11px] font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{step.head}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
              {t.limitsHead}
            </h3>
            <ul className="mt-3 space-y-2 rounded-2xl bg-amber-500/[0.07] p-4 ring-1 ring-amber-600/15">
              {t.limits.map((line) => (
                <li key={line} className="flex gap-2 text-sm leading-relaxed text-foreground/90">
                  <span aria-hidden className="mt-[7px] h-1.5 w-1.5 flex-none rounded-full bg-amber-500" />
                  {line}
                </li>
              ))}
            </ul>

            {sources.length > 0 && (
              <>
                <h3 className="mt-6 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted">
                  <BookOpen size={13} weight="bold" />
                  {t.sourcesHead}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t.sourcesNote}</p>
                <ul className="mt-3 space-y-3">
                  {sources.map((s, i) => {
                    const { lead, title, venue } = formatSource(s);
                    return (
                      <li
                        key={`${s.authors}-${s.year}-${i}`}
                        className="border-l-2 border-border pl-3"
                      >
                        {/* A dossier sometimes cites a study by author and year
                            with no title. That is still a checkable reference,
                            so it renders without one rather than being hidden. */}
                        <p className="text-sm text-foreground">
                          <span className="font-semibold">{lead}</span>
                          {title ? <span className="italic"> {title}</span> : null}
                          {venue ? <span className="text-muted">. {venue}</span> : null}
                        </p>
                        {s.role ? (
                          <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                            {s.role}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
