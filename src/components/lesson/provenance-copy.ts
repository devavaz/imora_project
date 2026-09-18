/**
 * Provenance copy — the one copy.
 *
 * Two surfaces make the same promise about the same lessons: the modal on a
 * lesson (`LessonProvenance`) and the sources panel on a course's curriculum
 * page (`CourseSources`). A claim about how content is made is exactly the
 * kind of text that must not exist twice — two copies drift, and a reader who
 * finds them disagreeing has been handed a reason not to believe either.
 *
 * Plain `.ts`, no React: both a client modal and a server-rendered panel read
 * it, and tests can read it without a renderer.
 */

export type Lang = "uz" | "en";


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
 * `kasb` — a career-map field. What the reader is deciding is whether to point
 * their twenties at this work, so the card states the chain: official labour
 * statistics in, an automated trace of every claim back to the dossier, a
 * human read after it, and the reports themselves at the foot of the card.
 *
 * `majors` — the majors board. Same chain over a different corpus, and the
 * card carries the method only: every figure on the plate already links to the
 * page it was read off, and the panel prints that bibliography itself, so a
 * second copy inside the card would be the same list twice.
 *
 * `engineering` — a subject-course lesson (software engineering) written from a
 * dossier of papers, standards and incident reports. Replication status is the
 * wrong promise here: this field has thin empirical evidence and most of what it
 * teaches is judgement rather than finding. What the reader needs to know is
 * that the attribution is right, that the incidents happened as described, and
 * where the course is telling them an opinion.
 */
export type Variant = "research" | "official" | "kasb" | "engineering" | "majors";

/**
 * The variants with a lesson list to hang a bibliography on — exactly those
 * whose `Copy` carries a `course` block. `CourseSources` accepts only these,
 * so writing that block and widening this union are the same change.
 */
export type CourseVariant = Extract<Variant, "research" | "engineering" | "official">;

/**
 * The track-scope headings — the copy for a bibliography covering a whole
 * lesson list rather than the one lesson on screen.
 *
 * Three variants carry one, because three have a page listing their lessons:
 * the two course variants, and `official`, whose admission package has exactly
 * that shape at `/admission/packages/<slug>`. `kasb` is a map and `majors` a
 * board; neither has a curriculum page to put a bibliography on, so neither
 * carries this block — and a variant without it simply cannot be handed to
 * `CourseSources`, which is a type error rather than a page that says "lesson"
 * three times in a section about a course.
 */
export interface CourseCopy {
  /** Section heading over the whole bibliography. */
  head: string;
  /** One line under it, stating what the list is. */
  note: string;
  /** Heading of the disclosure holding the build steps and the limits. */
  how: string;
  /** Label for the lessons a single work is cited by. */
  usedIn: string;
  /** "…all N lessons", for a work every lesson in the course cites. */
  usedInAll: (n: number) => string;
  /** Opens the rest of a bibliography too long to print whole. */
  showAll: (n: number) => string;
  /** The trust strip's three facts, in order. */
  facts: { lessons: (done: number, total: number) => string; works: (n: number) => string; check: string };
}

export interface Copy {
  button: string;
  title: string;
  intro: string;
  how: string;
  steps: { head: string; body: string }[];
  /**
   * The amber block, and optional because it is a claim about a *lesson*.
   * A course lesson teaches findings, so what the pipeline refuses to promise
   * is part of the finding; the two boards state what was checked and how, and
   * a reader there is picking a field rather than being taught a result. Both
   * renderers drop the section when a variant omits it.
   */
  limitsHead?: string;
  limits?: string[];
  sourcesHead: string;
  sourcesNote: string;
  course?: CourseCopy;
}

export const RESEARCH_COPY: Record<Lang, Copy> = {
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
    course: {
      head: "Kurs manbalari",
      note:
        "Bu kursning darslari quyidagi ishlardan yozilgan. Har biri to'liq nomi bilan berilgan — topib, o'zingiz tekshira olasiz.",
      how: "Bu kurs qanday tayyorlangan",
      usedIn: "Qaysi darslarda",
      usedInAll: (n: number) => `Barcha ${n} ta darsda`,
      showAll: (n: number) => `Barcha ${n} ta manbani ko'rsatish`,
      facts: {
        lessons: (done: number, total: number) => `${done}/${total} dars manbasi ko'rsatilgan`,
        works: (n: number) => `${n} ta manba`,
        check: "Mustaqil faktcheck",
      },
    },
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
    course: {
      head: "Course sources",
      note:
        "The lessons in this course were written from these works. Each is named in full, so you can find it and check it yourself.",
      how: "How this course was made",
      usedIn: "Cited by",
      usedInAll: (n: number) => `All ${n} lessons`,
      showAll: (n: number) => `Show all ${n} sources`,
      facts: {
        lessons: (done: number, total: number) => `${done} of ${total} lessons name their sources`,
        works: (n: number) => `${n} cited works`,
        check: "Independently fact-checked",
      },
    },
  },
};

export const OFFICIAL_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Manbalar",
    title: "Bu dars qanday tayyorlangan",
    intro:
      "Universitet tanlash — qaytarib bo’lmaydigan qaror, shuning uchun bu yerdagi har bir raqam rasmiy manbadan olingan va uning sanasi ko’rsatilgan. Quyida o’sha manbalar.",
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
    course: {
      head: "Paket manbalari",
      note:
        "Bu paketning darslari quyidagi rasmiy sahifalardan yozilgan. Har biri havolasi bilan berilgan — ochib, raqam hali kuchda ekanini o’zingiz tekshirasiz.",
      how: "Bu paket qanday tayyorlangan",
      usedIn: "Qaysi darslarda",
      usedInAll: (n: number) => `Barcha ${n} ta darsda`,
      showAll: (n: number) => `Barcha ${n} ta manbani ko’rsatish`,
      facts: {
        lessons: (done: number, total: number) => `${done}/${total} dars manbasi ko’rsatilgan`,
        works: (n: number) => `${n} ta rasmiy manba`,
        check: "Har bir raqamda sana bor",
      },
    },
  },
  en: {
    button: "Sources",
    title: "How this lesson was made",
    intro:
      "Choosing a university is hard to undo, so every figure here comes from an official source and carries the year it refers to. Those sources are below.",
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
    course: {
      head: "Package sources",
      note:
        "The lessons in this package were written from these official pages. Each one links to the register it was read off, so you can open it and check for yourself whether the figure still stands.",
      how: "How this package was made",
      usedIn: "Cited by",
      usedInAll: (n: number) => `All ${n} lessons`,
      showAll: (n: number) => `Show all ${n} sources`,
      facts: {
        lessons: (done: number, total: number) => `${done} of ${total} lessons name their sources`,
        works: (n: number) => `${n} official sources`,
        check: "Every figure is dated",
      },
    },
  },
};

export const KASB_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Manbalar",
    title: "Bu xarita qanday tayyorlangan",
    intro:
      "Bu xaritadagi har bir ish o'rni — kuni, kirish yo'li, kerakli ingliz tili, kim yollashi — rasmiy mehnat statistikasi va ish beruvchilarning o'z ma'lumotlaridan yig'ilgan. Har bir da'vo avval sun'iy intellekt bilan o'z manbasiga qaytarib solishtiriladi, so'ng odam qayta o'qib tasdiqlaydi. Manbalar shu kartaning oxirida — ochib, o'zingiz ko'rasiz.",
    how: "Qanday tekshiriladi",
    steps: [
      {
        head: "Birlamchi manbadan o'qiladi",
        body: "Har bir ish o'rni uchun alohida dalillar hujjati tuziladi: AQSh Mehnat statistikasi byurosi (BLS), Xalqaro mehnat tashkiloti (ILO), OECD, Eurostat va milliy statistika idoralari. Blog, forum yoki agentlik sahifasi manba sifatida ishlatilmaydi.",
      },
      {
        head: "Sun'iy intellekt har bir da'voni manbaga qaytaradi",
        body: "Avtomatik tekshiruv har bir raqam va da'voni hujjatdan qidiradi, manba sarlavhasi va havolasini shu hujjatga solishtiradi. Manbaga qaytmagan gap xaritaga umuman tushmaydi.",
      },
      {
        head: "So'ng odam qayta o'qiydi",
        body: "Tekshiruvdan o'tgan matnni odam boshdan-oxir o'qiydi: tashkilot nomi, yil, kirish yo'li va kim yollashi tasdiqlanadi. Faktik xato tuzatiladi, uslub va tuzilish o'zgartirilmaydi.",
      },
      {
        head: "Yo'llar haqiqiy",
        body: "Chiziq faqat odamlar shu qadamni amalda qiladigan joyda chiziladi. Bir qatordan ikkinchisiga sakrash — o'sha yo'l bosilgani uchun bor, chizma chiroyli chiqishi uchun emas.",
      },
      {
        head: "Maosh — daraja, taklif emas",
        body: "Raqamlar mamlakatlar va ish o'rinlarini bir-biriga nisbatan joylashtiradi — 2025/26 malakali ish haqi darajalari asosida. Ular yo'nalish tanlash uchun; aniq summani sizga taklif qilgan ish beruvchi aytadi.",
      },
      {
        head: "Har bir manba ochiq havola",
        body: "Ro'yxatdagi har bir ishni ochib, biz o'qigan sahifani o'zingiz ko'rasiz. Ko'rsatib bo'lmaydigan manbaga tayanmaymiz.",
      },
    ],
    sourcesHead: "Shu soha manbalari",
    sourcesNote:
      "Shu xaritani tuzishda ishlatilgan rasmiy hisobot va statistikalar. Har biri to'liq nomi bilan berilgan — topib, o'zingiz tekshira olasiz.",
  },
  en: {
    button: "Sources",
    title: "How this map was made",
    intro:
      "Every role on this map — the day, the way in, the English you need, who hires — is built from official labour statistics and employers' own data. Each claim is first traced back to its source by AI, then read again by a person before it ships. The sources are at the foot of this card, and they are open.",
    how: "How it is checked",
    steps: [
      {
        head: "Read from the primary source",
        body: "Each role gets its own evidence dossier, compiled from the bodies that publish the data: the US Bureau of Labor Statistics, the ILO, the OECD, Eurostat and national statistics offices. Blogs, forums and agency pages are not used as sources.",
      },
      {
        head: "AI traces every claim back to its source",
        body: "An automated pass looks up every figure and claim in the dossier and checks each source title and link against it. Anything that does not trace back never reaches the map.",
      },
      {
        head: "Then a person reads it again",
        body: "A human double-check follows: organisation names, years, the route in and who does the hiring are confirmed. Factual errors are corrected; the wording and structure are left alone.",
      },
      {
        head: "Routes are real",
        body: "An edge is drawn only where people actually make that move. A jump between rows is there because that jump is taken, not to make the diagram tidy.",
      },
      {
        head: "Pay is a level, not an offer",
        body: "The figures place countries and roles against each other on 2025/26 skilled-wage levels. They are for choosing a direction; the exact number comes from the employer making you an offer.",
      },
      {
        head: "Every source is one click away",
        body: "Open any work in the list and you see the same page we read. We do not lean on anything we cannot show you.",
      },
    ],
    sourcesHead: "Sources for this field",
    sourcesNote:
      "The official reports and statistics used to build this map. Each is named in full, so you can find it and check it yourself.",
  },
};

export const ENGINEERING_COPY: Record<Lang, Copy> = {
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
    course: {
      head: "Kurs manbalari",
      note:
        "Bu kursning darslari quyidagi maqola, standart va hisobotlardan yozilgan. Har biri to'liq nomi bilan berilgan — topib, o'zingiz tekshira olasiz.",
      how: "Bu kurs qanday tayyorlangan",
      usedIn: "Qaysi darslarda",
      usedInAll: (n: number) => `Barcha ${n} ta darsda`,
      showAll: (n: number) => `Barcha ${n} ta manbani ko'rsatish`,
      facts: {
        lessons: (done: number, total: number) => `${done}/${total} dars manbasi ko'rsatilgan`,
        works: (n: number) => `${n} ta manba`,
        check: "Fakt va fikr ajratilgan",
      },
    },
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
    course: {
      head: "Course sources",
      note:
        "The lessons in this course were written from these papers, standards and reports. Each is named in full, so you can find it and check it yourself.",
      how: "How this course was made",
      usedIn: "Cited by",
      usedInAll: (n: number) => `All ${n} lessons`,
      showAll: (n: number) => `Show all ${n} sources`,
      facts: {
        lessons: (done: number, total: number) => `${done} of ${total} lessons name their sources`,
        works: (n: number) => `${n} cited works`,
        check: "Fact separated from judgement",
      },
    },
  },
};

export const MAJORS_COPY: Record<Lang, Copy> = {
  uz: {
    button: "Tekshirilgan",
    title: "Bu maʼlumotlar qanday tekshirilgan",
    intro:
      "Bu doskadagi har bir yoʻnalish — maosh, ishga joylashish, AI taʼsiri — rasmiy statistikadan oʻqilgan. Har bir raqam avval sunʼiy intellekt bilan oʻz manbasiga qaytarib solishtiriladi, soʻng odam qayta oʻqib tasdiqlaydi. Panelning oxirida oʻsha manbalar va tekshirilgan sana turadi.",
    how: "Qanday tekshiriladi",
    steps: [
      {
        head: "Faqat rasmiy statistika",
        body: "Butunjahon sogʻliqni saqlash tashkiloti, Xalqaro mehnat tashkiloti, OECD, Eurostat, Jahon banki, AQSh Mehnat statistikasi byurosi va Oʻzbekiston Milliy statistika qoʻmitasi — raqamlar shu idoralarning oʻz nashrlaridan olinadi.",
      },
      {
        head: "Har bir raqam oʻz sahifasini nomlaydi",
        body: "Panelda koʻrgan har bir son qaysi hisobotning qaysi sahifasidan oʻqilganini oʻzi bilan olib yuradi va shu yerga havola qiladi. Manbasi koʻrsatilmagan raqam sahifaga hech qachon chiqmaydi.",
      },
      {
        head: "Sunʼiy intellekt tekshiradi, odam tasdiqlaydi",
        body: "Avtomatik tekshiruv matndagi har bir raqamni manbasiga solishtiradi, soʻng odam boshdan-oxir oʻqiydi: nashriyot, yil va koʻrsatkich maʼnosi tasdiqlanadi. Faktik xato tuzatiladi, uslub oʻzgartirilmaydi.",
      },
      {
        head: "Havolalar amalda ekani qayta tekshiriladi",
        body: "Ishlamaydigan havola tekshirilgandek koʻrinadi, lekin tekshirib boʻlmaydi. Shuning uchun keltirilgan har bir sahifa qayta sinovdan oʻtadi va nashriyot uni koʻchirsa, yangilanadi.",
      },
      {
        head: "Tekshirilgan sanasi koʻrsatiladi",
        body: "Har bir yoʻnalish oxirgi qachon tekshirilgani bilan beriladi. Maosh, bandlik va qabul shartlari oʻzgaradi — sana raqam qanchalik yangi ekanini oʻzingizga aytadi.",
      },
      {
        head: "Oʻzingiz tekshira olasiz",
        body: "Har bir manba ochiq havola. Ochib, biz oʻqigan sahifani koʻrasiz — koʻrsatib boʻlmaydigan maʼlumotga tayanmaymiz.",
      },
    ],
    sourcesHead: "Manbalar",
    sourcesNote:
      "Shu yoʻnalish boʻyicha oʻqilgan rasmiy nashrlar. Har biri toʻliq nomi bilan berilgan — topib, oʻzingiz tekshira olasiz.",
  },
  en: {
    button: "Verified",
    title: "How this is verified",
    intro:
      "Every field on this board — earnings, employment, AI exposure — is read out of official statistics. Each figure is first traced back to its source by AI, then read again by a person. The sources, and the date it was last checked, sit at the foot of the panel.",
    how: "How it is checked",
    steps: [
      {
        head: "Official statistics only",
        body: "The World Health Organization, the ILO, the OECD, Eurostat, the World Bank, the US Bureau of Labor Statistics and Uzbekistan's National Statistics Committee — the numbers come from those bodies' own publications.",
      },
      {
        head: "Every figure names the page it came from",
        body: "Each number in the panel carries the report and page it was read off, and links there. A figure that names no source never reaches the screen.",
      },
      {
        head: "AI checks it, a person confirms it",
        body: "An automated pass matches every number in the prose to the source holding it, then a person reads the whole entry: publisher, year and what the measure actually counts are confirmed. Factual errors are corrected; the wording is left alone.",
      },
      {
        head: "Links are re-checked",
        body: "A dead link looks checkable and is not, so every cited page is re-tested and updated when a publisher moves it.",
      },
      {
        head: "The check date is shown",
        body: "Each field carries the date it was last verified. Earnings, employment and entry requirements move, and the date tells you how fresh the number is.",
      },
      {
        head: "You can check it yourself",
        body: "Every source is an open link. Open it and you see the same page we read — we do not lean on anything we cannot show you.",
      },
    ],
    sourcesHead: "Sources",
    sourcesNote:
      "The official publications read for this field. Each is named in full, so you can find it and check it yourself.",
  },
};

export const COPY: Record<Variant, Record<Lang, Copy>> = {
  research: RESEARCH_COPY,
  official: OFFICIAL_COPY,
  kasb: KASB_COPY,
  engineering: ENGINEERING_COPY,
  majors: MAJORS_COPY,
};
