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

/**
 * Which claim the modal is making.
 *
 * `research` — a course lesson written from an evidence dossier of papers. What
 * the reader wants to know is whether the studies are real and whether they
 * replicated.
 *
 * `official` — an admission-package lesson written from official registers,
 * ministry portals and statistics releases. Replication is meaningless here;
 * what the reader needs is that every figure is dated, sourced to the body that
 * published it, and re-checkable, because tuition, visa rules and scholarship
 * counts all change between intakes.
 *
 * `kasb` — a career-map field. Salaries stay marked as samples until a listing
 * is wired; the button is on the toolbar either way, and the source list (and
 * the sourced-plate layer on the map) appear once that data is filled in.
 *
 * `engineering` — a subject-course lesson (software engineering) written from a
 * dossier of papers, standards and incident reports. Replication status is the
 * wrong promise here: this field has thin empirical evidence and most of what it
 * teaches is judgement rather than finding. What the reader needs to know is
 * that the attribution is right, that the incidents happened as described, and
 * where the course is telling them an opinion.
 */
type Variant = "research" | "official" | "kasb" | "engineering";

interface Copy {
  button: string;
  title: string;
  intro: string;
  how: string;
  steps: { head: string; body: string }[];
  limitsHead: string;
  limits: string[];
  sourcesHead: string;
  sourcesNote: string;
}

const RESEARCH_COPY: Record<Lang, Copy> = {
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

const OFFICIAL_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Manbalar",
    title: "Bu dars qanday tayyorlangan",
    intro:
      "Universitet tanlash — qaytarib bo’lmaydigan qaror, shuning uchun bu darsdagi har bir raqam rasmiy manbadan olingan va uning sanasi ko’rsatilgan. Quyida o’sha manbalar.",
    how: "Tayyorlash bosqichlari",
    steps: [
      {
        head: "Birlamchi manbalardan tadqiqot",
        body: "Har bir dars uchun alohida dalillar hujjati tuziladi: vazirlik va universitetlarning o’z sahifalari, milliy statistika idoralari, migratsiya xizmatlari, reyting tashkilotlarining e’lon qilingan metodikasi.",
      },
      {
        head: "Agent yoki blog manba emas",
        body: "O’quv agentliklari, forumlar va ko’chirma maqolalar faqat rasmiy sahifani topish uchun ishlatiladi. Darsga esa rasmiy sahifaning o’zi kiradi.",
      },
      {
        head: "Har bir raqamda sana bor",
        body: "To’lov, chegara summa, viza qoidasi va stipendiya soni har yili o’zgaradi. Shuning uchun har bir raqam qaysi qabul yiliga tegishli ekani aytiladi — eskirganini o’zingiz ko’rasiz.",
      },
      {
        head: "Raqam emas, uni topish o’rgatiladi",
        body: "Har bir darsda o’sha ma’lumot qaysi reyestr yoki portalning qaysi sahifasida turishi ko’rsatiladi. Qoida o’zgarsa, yangisini o’zingiz topa olasiz.",
      },
      {
        head: "Tasdiqlanmagani ishlatilmaydi",
        body: "Rasmiy manbadan tasdiqlab bo’lmagan da’vo alohida ro’yxatga olinadi va darsga umuman kiritilmaydi. Ma’lumot yo’q bo’lsa, darsda shundayligicha aytiladi.",
      },
    ],
    limitsHead: "Nimani va’da qilmaymiz",
    limits: [
      "Bu ma’lumot, maslahat emas: hech bir dars sizga qabul, viza, stipendiya yoki ish kafolatlamaydi.",
      "Raqamlar har bir qabul mavsumida o’zgaradi. Ariza berishdan oldin universitetning va migratsiya xizmatining o’z sahifasidan qayta tekshiring — bu sizning javobgarligingiz.",
      "O’rtacha ko’rsatkichlar guruhlarni tavsiflaydi, bitta talabani emas. Bitiruvchilarning o’rtacha maoshi sizga berilgan va’da emas.",
      "Biz hech bir agentlik yoki vositachini tavsiya qilmaymiz va ulardan komissiya olmaymiz.",
      "Darslar sun’iy intellekt yordamida shu manbalar asosida yoziladi, so’ng avtomatik va qo’lda tekshiriladi. Xato topsangiz, bizga yozing — tuzatamiz.",
    ],
    sourcesHead: "Shu darsning manbalari",
    sourcesNote:
      "Aynan shu darsni yozishda ishlatilgan sahifalar. Ularni o’zingiz ochib, raqamlar hali kuchda ekanini tekshirishingiz mumkin.",
  },
  en: {
    button: "Sources",
    title: "How this lesson was made",
    intro:
      "Choosing a university is hard to undo, so every figure in this lesson comes from an official source and carries the year it refers to. Those sources are below.",
    how: "How it is built",
    steps: [
      {
        head: "Researched from primary sources",
        body: "Each lesson gets its own dossier, compiled from ministry and university pages, national statistics offices, immigration authorities and the ranking bodies' own published methodologies.",
      },
      {
        head: "Agents and blogs are not sources",
        body: "Agencies, forums and rewritten articles are used only to find the official page. What reaches the lesson is the official page itself.",
      },
      {
        head: "Every figure is dated",
        body: "Fees, minimum-funds thresholds, visa rules and scholarship counts change every year, so each figure states the intake it belongs to. You can see for yourself when it has gone stale.",
      },
      {
        head: "The lookup is taught, not just the number",
        body: "Each lesson names the register or portal the figure lives on and what the field is called there, so you can find the current one after a rule changes.",
      },
      {
        head: "Unverified claims are left out",
        body: "Anything that could not be confirmed from an official source is listed separately and never taught. Where the data does not exist, the lesson says so.",
      },
    ],
    limitsHead: "What we do not claim",
    limits: [
      "This is information, not advice: no lesson guarantees admission, a visa, a scholarship or a job.",
      "Figures change every intake. Re-check the university's and the immigration authority's own pages before you apply — that check is yours to make.",
      "Averages describe groups, not one student. A median graduate salary is not a promise to you.",
      "We recommend no agency or intermediary, and take no commission from any.",
      "Lessons are written with AI assistance from the sources below, then checked automatically and by hand. If you find an error, tell us and we will fix it.",
    ],
    sourcesHead: "Sources for this lesson",
    sourcesNote:
      "The pages used to write this specific lesson. Open them yourself to check whether the figures are still current.",
  },
};

const KASB_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Manbalar",
    title: "Bu xarita qanday tayyorlangan",
    intro:
      "Har bir ish o'rni — kun, kirish, ingliz tili, kim yollaydi — ochiq aytiladi. Maosh raqamlari esa manbaga ulanmaguncha namuna: o'ylab topilgan, tuzilmani ko'rsatish uchun. Manba qo'shilganda u shu yerda ochiladi, va xaritada shu ish o'rni belgilangan qatlamda ko'rinadi.",
    how: "Qanday yoziladi",
    steps: [
      {
        head: "Yo'llar haqiqiy",
        body: "Chiziq faqat odamlar shu qadamni qiladigan joyda chiziladi. Bir qatordan ikkinchisiga sakrash — odamlar shu yo'lni bosganida.",
      },
      {
        head: "Qayerdan ishlash — birinchi savol",
        body: "Rang masofadan, mahalliy yoki chet elda ekanini ko'rsatadi. Bu maoshdan oldin keladi, chunki qayerdan turib ishlash mumkinligi kirish eshigini belgilaydi.",
      },
      {
        head: "Maosh manbaga ulanadi",
        body: "Har bir raqam e'lon, hisobot yoki ochiq reytingga bog'lanadi. Manbasi yo'q raqam xaritaga 'tasdiqlangan' deb tushmaydi.",
      },
      {
        head: "Tasdiqlanmagani namuna",
        body: "Hali ulanmagan maosh o'ylab topilgan deb qoladi — tuzilmani ko'rsatish uchun, ishonch uchun emas.",
      },
      {
        head: "Siz tekshira olasiz",
        body: "Har bir manba ochiq havola. Raqam hali amalda ekanini o'zingiz kirib ko'rasiz — e'lonlar eskiradi.",
      },
    ],
    limitsHead: "Nimani va'da qilmaymiz",
    limits: [
      "Bu ma'lumot, maslahat emas: hech qanday ish o'rni yoki maosh va'da qilinmaydi.",
      "Raqamlar eskiradi. E'lonni yoki hisobotni o'zingiz qayta tekshiring — bu tekshiruv sizniki.",
      "O'rtacha guruhni tasvirlaydi, sizni emas. Bir ishning 'odatiy' maoshi sizga beriladigan taklif emas.",
      "Hech qanday agentlik yoki ish beruvchidan komissiya olmaymiz va hech kimni tavsiya qilmaymiz.",
      "Xarita sun'iy intellekt yordamida yoziladi, so'ng tekshiriladi. Xato topsangiz, ayting — tuzatamiz.",
    ],
    sourcesHead: "Shu soha manbalari",
    sourcesNote:
      "Shu xarita uchun ishlatilgan e'lonlar va hisobotlar. Ochib, raqam hali amalda ekanini o'zingiz ko'ring.",
  },
  en: {
    button: "Sources",
    title: "How this map was made",
    intro:
      "Every job — the day, the way in, the English, who hires — is said plainly. Salary figures stay samples until they are wired to a listing: invented, to show the shape. When a source is added it appears here, and that job lights up on the map.",
    how: "How it is built",
    steps: [
      {
        head: "Routes are real",
        body: "An edge is drawn only where people actually make that move. A jump between rows exists because that jump is taken.",
      },
      {
        head: "Where you can work comes first",
        body: "Colour answers remote, local or abroad. That question sits before pay, because it is the door.",
      },
      {
        head: "Pay traces to a source",
        body: "Every figure is tied to a listing, a report or a public ranking. A number with no source does not ship as confirmed.",
      },
      {
        head: "Unsourced stays a sample",
        body: "A salary not yet wired stays marked as invented — to show the landscape, not to be believed.",
      },
      {
        head: "You can check",
        body: "Every source is an open link. Listings go stale; re-checking them is yours to do.",
      },
    ],
    limitsHead: "What we do not claim",
    limits: [
      "This is information, not advice: no job and no salary is promised.",
      "Figures go stale. Re-check the listing or the report yourself — that check is yours to make.",
      "Averages describe groups, not you. A typical headline is not an offer.",
      "We recommend no agency or employer, and take no commission from any.",
      "The map is written with AI assistance, then checked. If you find an error, tell us and we will fix it.",
    ],
    sourcesHead: "Sources for this field",
    sourcesNote:
      "The listings and reports used to build this map. Open them yourself to check whether the figures are still current.",
  },
};

const ENGINEERING_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Manbalar",
    title: "Bu dars qanday tayyorlangan",
    intro:
      "Har bir dars bitta mavzu bo'yicha maxsus yig'ilgan dalillar hujjatidan yoziladi — asl maqola, standart, rasmiy hisobot va amaliyotchi kitoblaridan, xotiradan emas.",
    how: "Tayyorlash bosqichlari",
    steps: [
      {
        head: "Birlamchi manbadan o'qiladi",
        body: "G'oyaning kelib chiqishi asl maqola yoki kitobdan olinadi. Ko'p tarqalgan noto'g'ri talqin (masalan, Royce va 'waterfall') dars ichida tuzatiladi.",
      },
      {
        head: "Har bir hodisa hujjatlashtirilgan",
        body: "Darsda tilga olingan avariya, loyiha yoki tizim — rasmiy tergov hisoboti, post-mortem yoki muhandislik blogidan olingan real voqea. To'qib chiqarilgan misol yo'q.",
      },
      {
        head: "Fakt va muhandislik fikri ajratiladi",
        body: "Standart nima deyishi — fakt. 'Microservices qachon arziydi' — muhandislik fikri. Dars qaysi biri ekanini aytadi va bahsli joyda ikkala tomonni beradi.",
      },
      {
        head: "Mustaqil faktcheck",
        body: "Dars yozilgandan so'ng xuddi shu dalillar asosida qayta tekshiriladi: muallif, yil, standart raqami va hodisa tafsilotlari tuzatiladi, uslub va tuzilish o'zgartirilmaydi.",
      },
    ],
    limitsHead: "Nimani va'da qilmaymiz",
    limits: [
      "Dasturiy injiniringda empirik dalil kam. Ko'p amaliyot keng qo'llanadi, lekin qat'iy o'lchanmagan — dars buni yashirmaydi.",
      "Bu yerdagi hech bir tavsiya har qanday loyihaga to'g'ri kelmaydi. Har bir yechimning narxi bor va u dars ichida aytiladi.",
      "Vositalar va versiyalar tez o'zgaradi. Dars vosita emas, tamoyilni o'rgatadi.",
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
      "Each lesson is written from an evidence dossier compiled for that one topic — original papers, standards, official incident reports and practitioner books, not from memory.",
    how: "How it is built",
    steps: [
      {
        head: "Read from the primary source",
        body: "An idea's origin comes from the paper or book itself, and the lesson corrects the popular misreading of it where there is one (Royce and \"waterfall\" being the classic).",
      },
      {
        head: "Every incident is documented",
        body: "The outages, projects and systems a lesson describes are real, taken from inquiry board reports, published post-mortems and engineering write-ups. No invented case studies.",
      },
      {
        head: "Fact is separated from judgement",
        body: "What a standard says is fact. When microservices are worth their cost is judgement. The lesson says which it is handing you, and gives both sides where practitioners genuinely disagree.",
      },
      {
        head: "Independently fact-checked",
        body: "After writing, the lesson is re-checked against the same evidence: authors, years, standard numbers and incident details are corrected; voice and structure are left alone.",
      },
    ],
    limitsHead: "What we do not promise",
    limits: [
      "Software engineering has thin empirical evidence. Much of what it teaches is widely practised rather than rigorously measured, and the lessons say so.",
      "No recommendation here fits every project. Each choice has a cost, and the lesson names it.",
      "Tools and versions move fast. The lessons teach the durable idea, not the tool.",
      "Lessons are written with AI assistance from these sources, then checked automatically and by hand. Tell us if you find an error and we will fix it.",
    ],
    sourcesHead: "Sources for this lesson",
    sourcesNote:
      "These are the works this lesson was written from. They are deliberately not shown as citations inside the lesson.",
  },
};

const COPY: Record<Variant, Record<Lang, Copy>> = {
  research: RESEARCH_COPY,
  official: OFFICIAL_COPY,
  kasb: KASB_COPY,
  engineering: ENGINEERING_COPY,
};

function formatSource(s: LessonSource) {
  const bits = [s.authors, s.year ? `(${s.year})` : ""].filter(Boolean).join(" ");
  return { lead: bits, title: s.title, venue: s.venue };
}

export default function LessonProvenance({
  sources,
  lang = "en",
  variant = "research",
}: {
  sources: LessonSource[];
  lang?: Lang;
  variant?: Variant;
}) {
  const t = COPY[variant][lang];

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
                        {/* Only the admission packages set `url`, and there it is
                            the point: the reader is meant to open the register
                            and check whether the figure has expired. */}
                        {s.url ? (
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="mt-0.5 block break-all text-[12px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            {s.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                          </a>
                        ) : null}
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
