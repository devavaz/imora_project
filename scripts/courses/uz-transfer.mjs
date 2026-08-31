// Uzbek L1 → English transfer errors: the one thing a translated course has
// that an imported English course cannot.
//
// A generic IELTS lesson tells every learner on earth the same thing about
// articles. An Uzbek learner needs to know *why* they keep dropping them: Uzbek
// has no article system at all, so there is no habit to transfer — only a hole.
// That is a different lesson, and it is the reason to teach IELTS in Uzbek
// rather than to simply translate an English course into Uzbek.
//
// Everything below is a structural contrast between the two languages, not a
// statistic. There is no published error-frequency corpus for Uzbek IELTS
// candidates, so the prompt is forbidden from quoting percentages here — the
// contrast is the evidence, and "O'zbek tilida X yo'q, shuning uchun Y" is a
// claim a reader can check against their own grammar.
//
// Consumed by localize-lessons.mjs (and available to verify-lessons.mjs). The
// per-skill split matters: a pronunciation contrast is gold in a Speaking
// lesson and noise in a Reading one, and a lesson that reaches for an
// irrelevant contrast to satisfy the rule is worse than one that skips it.

/** Grammar/syntax contrasts — relevant to Writing, Reading, Speaking. */
const GRAMMAR = `- ARTIKLLAR: o'zbek tilida artikl (a / an / the) tizimi umuman yo'q. Bu eng katta xato manbai — o'rganuvchi artiklni "unutmaydi", uning ona tilida bu kategoriya mavjud emas. Shuning uchun artikl har doim ongli qaror bo'lishi kerak.
- SON VA KO'PLIK: o'zbek tilida sanoq son yoki miqdor so'zidan keyin ot BIRLIKDA keladi ("besh kitob", "ko'p talaba", "turli xil muammo"). Ingliz tilida bu shart teskari: five bookS, many studentS, various problemS. "Various ecosystem" xatosi to'g'ridan-to'g'ri shu odatdan keladi.
- SO'Z TARTIBI: o'zbek tili SOV (ega – to'ldiruvchi – kesim), ingliz tili SVO (ega – kesim – to'ldiruvchi). Uzun gap yozganda fe'l gap oxiriga sirg'alib ketadi.
- KO'MAKCHILAR vs KELISHIK QO'SHIMCHALARI: o'zbekcha -da, -ga, -dan qo'shimchalari ingliz predloglariga bir xil mos tushmaydi. "Dushanba kuni" → "in Monday" (to'g'risi: on Monday), "bog'liq" → "depend from" (to'g'risi: depend on).
- OLMOSHLAR: o'zbekcha "u" bir vaqtning o'zida he, she va it ma'nosini beradi. Speaking va Writing da ayol haqida "he" deb yuborish juda tez-tez uchraydi.
- ZAMONLAR: o'zbek tilida Present Perfect ning aniq ekvivalenti yo'q, shuning uchun Past Simple bilan chalkashadi ("I visited London three times" ↔ "I have visited London three times").
- EGASIZ GAPLAR: o'zbekcha gap egasiz bo'lishi mumkin ("Yomg'ir yog'yapti"), ingliz tilida esa formal ega shart: "It is raining", "There are many reasons".`;

/** Sound-system contrasts — Speaking (production) and Listening (perception). */
const PHONOLOGY = `- UNDOSH BIRIKMALARI: o'zbek tilida so'z boshida /sp/, /st/, /sk/ kabi birikmalar kelmaydi, shuning uchun oldiga unli qo'shib yuboriladi: "sport" → "isport", "student" → "istudent". Speaking da bu darhol seziladi va Pronunciation ballini pasaytiradi.
- /æ/ va /e/: o'zbek tilida /æ/ tovushi yo'q, shuning uchun "bad"/"bed", "man"/"men", "sat"/"set" juftliklari qo'shilib ketadi — Speaking da ham, Listening da ham.
- /w/ va /v/: o'zbekcha "v" labio-dental, ingliz /w/ esa lablar bilan aylantirib aytiladi. "West" → "vest", "wine" → "vine".
- /θ/ va /ð/ (think, this): o'zbek tilida bu tovushlar yo'q — odatda /s/, /t/ yoki /z/, /d/ bilan almashtiriladi.
- UNLI CHO'ZIQLIGI: o'zbek tilida unli cho'ziqligi ma'no farqlamaydi, ingliz tilida farqlaydi: ship/sheep, full/fool, live/leave.
- URG'U: o'zbek tilida urg'u odatda oxirgi bo'g'inda va barqaror. Ingliz tilida urg'u ko'chuvchi va ma'no farqlaydi (REcord ot, reCORD fe'l; THIRteen va THIRty). Listening da 13/30 xatosining asosiy sababi shu.
- HARF NOMLARI: o'zbek lotin alifbosidagi harf nomlari ingliz tilidagidan boshqacha (o'zbekcha "E" — /e/, inglizcha /iː/). Listening Section 1 da ism harflab aytilganda aynan shu chalkashlik javobni yo'qotadi.`;

/** Vocabulary traps that arrive through Russian, not through English. */
const LEXIS = `- RUS TILI ORQALI KIRGAN SOXTA DO'STLAR (false friends) — bu o'zbek o'quvchisining o'ziga xos tuzog'i:
  "actual" inglizchada "haqiqiy", "aktual" ma'nosida EMAS (dolzarb = current, topical, relevant).
  "magazine" — jurnal, "magazin" (do'kon) emas (shop, store).
  "fabric" — mato, "fabrika" (zavod) emas (factory, plant).
  "accurate" — aniq, "akkurat" (ozoda) emas (tidy, neat).
  "sympathetic" — hamdard, "simpatichniy" (chiroyli) emas (attractive, likeable).
  "intelligent" — aqlli, "intelligent" (ziyoli) emas (cultured, educated person).
- RUSCHA IMLO: "recomendation" (rus. рекомендация ta'sirida), "adress", "proffessor" kabi ikkilangan/tushib qolgan harflar.
- FORMALLIK DARAJASI: o'zbekcha ilmiy uslub ingliz akademik uslubidan ko'ra hissiyotliroq va uzunroq gaplarga moyil. IELTS Writing da bu "flowery"/"overwritten" bo'lib baholanadi.`;

/**
 * The transfer block for one skill.
 *
 * Scoped deliberately: Listening and Speaking get the sound system, Writing and
 * Reading get the grammar, everyone gets the Russian-mediated false friends
 * because those cost marks in every module. `start` gets the lot — those courses
 * are the whole-exam orientation, and the transfer map is exactly the kind of
 * thing a beginner should meet once, early.
 */
export function uzTransferBlock(skillKey) {
  const k = String(skillKey || "").toLowerCase();
  const parts = [];
  if (k === "writing" || k === "reading" || k === "speaking" || k === "start") parts.push(GRAMMAR);
  if (k === "speaking" || k === "listening" || k === "start") parts.push(PHONOLOGY);
  parts.push(LEXIS);

  return `
O'ZBEK TILIDAN INGLIZ TILIGA O'TADIGAN XATOLAR (bu kursning asosiy ustunligi)
Bu kurs o'zbek o'quvchisi uchun yozilyapti, shuning uchun u umumiy IELTS darsligi ayta olmaydigan narsani aytishi kerak: MA'LUM bir xato NEGA aynan o'zbek tilida so'zlashuvchida takrorlanadi.

${parts.join("\n")}

QOIDALAR:
- Yuqoridagilardan faqat SHU darsning mavzusiga tabiiy bog'lanadiganini oling — odatda bittasi kifoya, ko'pi bilan ikkitasi. Mavzuga aloqasi yo'q kontrastni zo'rlab kiritish darsni buzadi; bunday holda umuman kiritmang.
- Uni alohida "o'zbeklar uchun eslatma" bo'limi qilib emas, darsning o'z mantiqiga qo'shib yuboring — xato tahlil qilinayotgan joyda "buning sababi: o'zbek tilida ..." deb izohlang.
- Bu yerda foiz yoki statistika YO'Q va siz ham keltirmang ("o'zbek o'quvchilarning 70 foizi..." kabi raqam to'qib chiqarilgan bo'ladi). Ikki tilning tuzilishidagi farq — dalilning o'zi.
- Taqqoslashda inglizcha misol inglizcha, o'zbekcha misol o'zbekcha yoziladi; ikkalasi ham aniq va qisqa bo'lsin.`;
}

export { GRAMMAR as UZ_TRANSFER_GRAMMAR, PHONOLOGY as UZ_TRANSFER_PHONOLOGY, LEXIS as UZ_TRANSFER_LEXIS };
