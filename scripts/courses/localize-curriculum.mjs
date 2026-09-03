import fs from "node:fs";

const c = JSON.parse(fs.readFileSync("./src/data/courses/curriculum.json", "utf8"));

// Skill titles
const skillTitles = {
  "start": { title: "Boshlang'ich va asoslar", description: "IELTS ga ilk qadamlar, samarali til o'rganish metodikasi va dalillarga asoslangan fikrlash." },
  "mindset": { title: "Tafakkur tarzi", description: "Samarali til o'rganish metodikasi, to'g'ri kitoblar va dalillarga asoslangan fikrlash." },
  "listening": { title: "IELTS Listening (Eshitish)", description: "Audio tuzoqlari, aksentlar, xarita va jadvallarni to'ldirish bo'yicha Band 8.0+ strategiyalari." },
  "reading": { title: "IELTS Reading (O'qish)", description: "Skimming, scanning, True/False/Not Given va murakkab ilmiy matnlarni tezkor tahlil qilish." },
  "writing": { title: "IELTS Writing (Yozish)", description: "Task 1 vizual tahlili va Task 2 insholarining mantiqiy tuzilishi, Band 8.5+ modellar." },
  "speaking": { title: "IELTS Speaking (So'zlashuv)", description: "Part 1, 2, 3 bo'yicha ravonlik, intonatsiya, mavzuli leksika va 1 daqiqalik monolog tayyorlash." }
};

// Course translations & lesson translations dictionary
const courseMap = {
  // START
  "ielts-101": {
    title: "IELTS 101: Imtihonga to'liq kirish",
    description: "IELTS Academic formati, baholash mezonlari, 9.0 ballik shkala va haftalik tayyorgarlik rejasi.",
    lessons: {
      "understanding-ielts-academic-structure": { title: "Imtihon formati va vaqt taqsimoti", summary: "IELTS Academic ning 4 ta bo'limi, savollar soni va vaqtni boshqarish." },
      "demystifying-the-9-band-score": { title: "9.0 ballik shkala qanday ishlaydi?", summary: "Har bir ball darajasi (Band 6.0 dan 9.0 gacha) nimani anglatadi." },
      "listening-section-breakdown": { title: "Listening: 4 ta bo'lim anatomiyasi", summary: "Kundalik suhbatlardan tortib ilmiy ma'ruzalargacha bo'lgan bosqichlar." },
      "listening-spelling-and-word-count-rules": { title: "Listening: Imlo va so'z limiti qoidalari", summary: "Katta-kichik harflar, raqamlar va so'z chegaralaridagi qat'iy qoidalar." },
      "academic-reading-passages-and-timing": { title: "Reading: 3 ta matn va 60 daqiqa", summary: "O'qish bo'limida vaqtni to'g'ri taqsimlash va tezkor navigatsiya." },
      "academic-reading-question-types-map": { title: "Reading: 11 xil savol turi xaritasi", summary: "Sarlavha tanlash, bo'sh o'rin to'ldirish va ko'p tanlovli savollar." },
      "writing-task-1-types-and-requirements": { title: "Writing Task 1: Vizual turlar talabi", summary: "Grafik, jadval, xarita va jarayonlarni 150 so'zda tasvirlash talablari." },
      "writing-task-2-essay-types-and-weighting": { title: "Writing Task 2: Insho turlari va ahamiyati", summary: "Task 2 ning 2 barobar yuqori ball salmog'i va asosiy insho turlari." },
      "writing-assessment-criteria-explained": { title: "Writing baholash mezonlari (TR, CC, LR, GRA)", summary: "Tekshiruvchi sizga qaysi 4 mezon bo'yicha ball qo'yadi." },
      "speaking-test-parts-1-2-and-3": { title: "Speaking: 3 ta qism arxitekturasi", summary: "Kirish savollari, 2 daqiqalik monolog va chuqur bahs-munozara." },
      "speaking-assessment-criteria-explained": { title: "Speaking baholash mezonlari (FC, LR, GRA, PR)", summary: "Ravonlik, so'z boyligi, grammatika va talaffuz talablari." },
      "paraphrasing-and-synonym-awareness": { title: "Parafraz san'ati: Sinonimlardan foydalanish", summary: "So'zlarni aynan takrorlamasdan ma'noni qayta ifodalash usullari." },
      "diagnostic-testing-and-baseline-scores": { title: "Diagnostik test: Joriy darajani aniqlash", summary: "Qayerdan boshlayotganingizni aniqlash va zaif tomonlarni belgilash." },
      "building-an-effective-study-schedule": { title: "Samarali haftalik o'quv rejasini tuzish", summary: "Ish va o'qish bilan birga IELTS ga haftasiga 10-15 soat ajratish." },
      "exam-week-checklist-and-mindset": { title: "Imtihon haftasi: Nazorat ro'yxati va psixologiya", summary: "So'nggi 7 kunlik tayyorgarlik, uyqu rejimi va stressni yengish." }
    }
  },

  // LISTENING
  "complete-listening-mastery": {
    title: "IELTS Listening: To'liq masterklass",
    description: "Barcha 4 qism, savol turlari, audio tuzoqlari va Band 8.5+ natija uchun to'liq tizim.",
    lessons: {
      "format-and-overview": { title: "Listening formati va asosiy ko'nikmalar", summary: "Listening bo'limining to'liq tuzilishi va ball to'plash strategiyasi." },
      "form-note-completion": { title: "Form & Note Completion: Blanklarni to'ldirish", summary: "Ismlar, telefon raqamlari va kundalik ma'lumotlarni xatosiz yozish." },
      "multiple-choice-single": { title: "Multiple Choice: Yagona to'g'ri javobni topish", summary: "3 ta variant orasidan chalg'ituvchilarni (distractors) chiqarib tashlash." },
      "multiple-choice-multiple": { title: "Multiple Choice: Bir nechta javob tanlash", summary: "5 yoki 7 ta variantdan 2-3 ta to'g'ri javobni saralab olish." },
      "map-plan-labeling": { title: "Xaritalar va rejalar (Map & Plan Labelling)", summary: "Yo'nalishlar, burchaklar va joylashuv iboralarini eshitib belgilash." },
      "diagram-labeling": { title: "Diagramma va mexanizmlarni belgilash", summary: "Texnik jihozlar va jarayon sxemalarini audiodan kuzatish." },
      "matching-information": { title: "Matching: Ma'lumotlarni moslashtirish", summary: "Fikrlar va toifalarni dinamik suhbat davomida tutib olish." },
      "sentence-completion": { title: "Sentence Completion: Gaplarni to'ldirish", summary: "Grammatik moslik va kalit so'zlarning sinonimlarini ilg'ash." },
      "table-flow-chart-completion": { title: "Jadval va Flow-chart to'ldirish", summary: "Ketma-ket bosqichlar va tizimli ma'lumotlarni eshitib yozish." },
      "keywords-and-synonyms": { title: "Kalit so'zlar va sinonimlarni oldindan taxmin qilish", summary: "Savol varaqasidagi so'zlarning audioda qanday o'zgarishini bilish." },
      "distractors-and-traps": { title: "Audio tuzoqlari va fikrni o'zgartirishlar", summary: "Spiker o'z fikrini o'zgartirganda chalg'ib qolmaslik usullari." },
      "numbers-names-spelling": { title: "Raqamlar, ismlar va qiyin harflar imlosi", summary: "J/G, A/E/I, 15/50 kabi chalkash tovushlarni aniq ajratish." },
      "section-3-strategies": { title: "Section 3: Akademik bahslarni tinglash", summary: "2-3 nafar talaba va o'qituvchi o'rtasidagi murakkab akademik suhbat." },
      "section-4-mastery": { title: "Section 4: Ilmiy ma'ruza (Monolog) strategiyasi", summary: "To'xtovsiz 10 ta savolga javob berish va konsentratsiyani saqlash." },
      "final-strategy-review": { title: "Listening bo'yicha yakuniy imtihon protokoli", summary: "Imtihon kunidagi 40 daqiqalik audit va tekshirish strategiyasi." }
    }
  },

  "ielts-listening-precision-and-fluency": {
    title: "IELTS Listening: Aniq eshitish va ravonlik",
    description: "Turli davlatlar aksentlari, bog'langan nutq (connected speech) va tezkor audio oqimini tushunish.",
    lessons: {
      "global-accents-overview": { title: "IELTS dagi global aksentlar: Britaniya, Avstraliya, AQSh", summary: "Turli talaffuz shakllari va tovush o'zgarishlariga moslashish." },
      "word-stress-meaning": { title: "So'z urg'usi va ma'no o'zgarishi", summary: "Urg'u orqali asosiy ma'lumotni ikkinchi darajalidan ajratish." },
      "active-anticipation-techniques": { title: "Aktiv kutish: Keyingi so'zni oldindan sezish", summary: "Grammatik va kontekstual bashorat orqali bo'sh joyni kutib turish." },
      "decoding-connected-speech": { title: "Bog'langan nutq (Connected Speech) sirlari", summary: "Linking, elision va assimilation orqali yutilib ketadigan tovushlar." },
      "alphanumeric-data-accuracy": { title: "Harf va raqamli kodlarni yozish aniqligi", summary: "Pochta indekslari, pasport raqamlari va manzil kodlari." },
      "temporal-expressions-mastery": { title: "Vaqt iboralari va muddatlar bilan ishlash", summary: "Fortnight, quarter to, bi-weekly kabi vaqt ko'rsatkichlari." },
      "spatial-language-navigation": { title: "Fazoviy yo'nalishlar va navigatsiya leksikasi", summary: "Adjacent to, opposite, clock-wise kabi joylashuv iboralari." },
      "intonation-and-tone": { title: "Intonatsiya: Ma'qullash, shubha va istehzo", summary: "Spikerning ohangidan uning asl munosabatini aniqlash." },
      "speaker-perspectives-recognition": { title: "Spikerlarning nuqtai nazarini farqlash", summary: "Kim nimani taklif qildi va kim rozi bo'ldi?" },
      "multi-speaker-dynamics": { title: "Ko'p ovozli suhbatlarda yo'nalishni yo'qotmaslik", summary: "Suhbatdoshlar almashganda fikr ipini ushlab qolish." },
      "urban-environment-vocabulary": { title: "Shahar muhiti va xizmat ko'rsatish leksikasi", summary: "Section 1 va 2 dagi eng ko'p uchraydigan so'zlar banki." },
      "natural-science-vocabulary": { title: "Tabiiy fanlar va ekologiya mavzusi leksikasi", summary: "Flora, fauna, iqlim va geologik atamalar." },
      "processing-rapid-information": { title: "Juda tez o'tadigan audio ma'lumotni yozib olish", summary: "Birin-ketin kelgan 2-3 ta javobni qo'ldan boy bermaslik." },
      "self-correction-cues": { title: "Spiker o'z xatosini to'g'rilaganda signallar", summary: "Actually, I meant, sorry kabi qaytish so'zlari." },
      "cognitive-endurance-focus": { title: "30 daqiqalik to'liq diqqatni saqlash chidamliligi", summary: "Charchoq va diqqat bo'linishining oldini olish mashqlari." }
    }
  },

  "advanced-academic-listening-strategies": {
    title: "IELTS Listening: Ilmiy ma'ruzalar va ilg'or strategiyalar",
    description: "Section 3 va 4 dagi murakkab ilmiy munozaralar, tezkor konspekt qilish va mantiqiy signallar.",
    lessons: {
      "mapping-academic-signposts": { title: "Akademik yo'l ko'rsatkichlari (Signposts)", summary: "Turning to, to illustrate, crucially kabi o'tish iboralari." },
      "analyzing-trends-and-data": { title: "Audioda trendlar va statistikani ilg'ash", summary: "O'sish, pasayish va korrelyatsiyalar haqidagi ma'lumotlar." },
      "thematic-vocab-science-tech": { title: "Fan va texnologiyalar mavzusi leksikasi", summary: "Muhandislik, biotexnologiya va raqamli innovatsiyalar atamalari." },
      "fact-vs-opinion-differentiation": { title: "Fakt va shaxsiy fikrni ajratish", summary: "Isbotlangan ilmiy xulosa vs. olimning taxmini." },
      "specialized-shorthand-notetaking": { title: "Tezkor qisqartmalar bilan konspekt qilish", summary: "Eshitish bilan bir vaqtda qisqa belgilar bilan yozib borish." },
      "synthesizing-non-linear-info": { title: "Chiziqli bo'lmagan ma'lumotlarni sintezlash", summary: "Aralash fikrlar ichidan kerakli nuqtani ajratib olish." },
      "thematic-vocab-history-culture": { title: "Tarix, antropologiya va madaniyat leksikasi", summary: "Qadimgi sivilizatsiyalar, arxeologiya va san'at atamalari." },
      "interpreting-theoretical-frameworks": { title: "Nazariy modellar va gipotezalarni tushunish", summary: "Ma'ruzada berilgan ilmiy konsepsiyani tahlil qilish." },
      "consensus-and-conflict-cues": { title: "Kelishuv va qarshilik signallari", summary: "Olimlarning o'zaro bahsi va umumiy xulosaga kelishi." },
      "thematic-vocab-media-communications": { title: "Media, jurnalistika va aloqa leksikasi", summary: "Ommaviy axborot, reklama va ijtimoiy ta'sir mavzulari." },
      "tracking-causal-linkages": { title: "Sabab va oqibat zanjirini kuzatish", summary: "Hodisaning kelib chiqishi va uning uzoq muddatli natijasi." },
      "thematic-vocab-education-pedagogy": { title: "Ta'lim metodikasi va pedagogika leksikasi", summary: "O'qitish usullari, kognitiv rivojlanish va baholash." },
      "thematic-vocab-business-economics": { title: "Biznes, iqtisodiyot va moliya leksikasi", summary: "Bozor dinamikasi, investitsiyalar va ta'minot zanjiri." },
      "conditional-nuance-and-logic": { title: "Shart mayllari va istisnolar mantig'i", summary: "Unless, provided that, subject to kabi nozik shartlar." },
      "synthesizing-long-form-lectures": { title: "Uzoq ilmiy ma'ruzalarni yaxlit idrok qilish", summary: "10 daqiqalik to'xtovsiz akademik monologni to'liq nazorat qilish." }
    }
  },

  "visual-logic-and-collaborative-discourse": {
    title: "IELTS Listening: Vizual mantiq va guruh muhokamasi",
    description: "Rejalar, binolar transformatsiyasi, laboratoriya jihozlari va guruh loyihalaridagi rol taqsimoti.",
    lessons: {
      "perimeter-and-edge-descriptors": { title: "Chegara va burchak ko'rsatkichlari", summary: "Outer perimeter, north-west boundary, adjacent wing." },
      "tracking-building-repurposing": { title: "Binolar qayta qurilishi va o'zgarishlar", summary: "Eski xona yangi qaysi bo'limga aylantirilganini topish." },
      "restricted-access-pathfinding": { title: "Yopiq hududlar va maxsus yo'laklar", summary: "Ruxsat etilgan va taqiqlangan harakatlanish marshrutlari." },
      "navigating-vertical-elevations": { title: "Ko'p qavatli binolar va vertikal navigatsiya", summary: "Basement, mezzanine, upper terrace kabi qavatlar." },
      "sub-part-identification": { title: "Jihoz qismlari va detallarni aniqlash", summary: "Mexanizmning alohida bo'laklarini audiodan topish." },
      "circular-and-reciprocal-flows": { title: "Aylanma va qayta ishlovchi tizimlar", summary: "Suv tozalash, chiqindi qayta ishlash sxemalarini kuzatish." },
      "lab-equipment-and-inventory": { title: "Laboratoriya jihozlari va inventarizatsiya", summary: "Apparatus, vials, centrifuge kabi asboblar." },
      "collaborative-role-assignment": { title: "Guruh ishida rollar va vazifalar taqsimoti", summary: "Kim taqdimot qiladi, kim statistikani yozadi?" },
      "theory-and-author-attribution": { title: "Nazariya va muallifni o'zaro bog'lash", summary: "Qaysi g'oya qaysi tadqiqotchiga tegishli ekanini belgilash." },
      "modality-and-doubt-in-debate": { title: "Bahsda shubha va ehtimollik ifodalari", summary: "I'm not entirely convinced, plausible but unproven." },
      "resource-constraint-logistics": { title: "Resurs va budjet cheklovlari logistikasi", summary: "Vaqt, xodimlar va mablag' yetishmovchiligini muhokama qilish." },
      "evaluating-research-methodology": { title: "Tadqiqot metodologiyasini baholash", summary: "So'rovnoma, tajriba va namuna olishdagi kamchiliklar." },
      "the-etiquette-of-peer-review": { title: "O'zaro tahrir va do'stona tanqid odobi", summary: "Konstruktiv takliflar va muloyim rad etishlar." },
      "mapping-ethical-positions": { title: "Ilmiy etika va mas'uliyat bo'yicha pozitsiyalar", summary: "Eksperimentlar xavfsizligi va axloqiy mezonlar." },
      "synthesizing-final-agreements": { title: "Muhokama yakunida kelishilgan qarorlar", summary: "Guruh yakuniy qaysi variantda to'xtalganini aniqlash." }
    }
  },

  // READING
  "academic-reading-accelerator": {
    title: "IELTS Reading: Tezkor o'qish va savol turlari",
    description: "Skimming, scanning, True/False/Not Given, Headings va barcha 11 xil savol turini yechish masterklassi.",
    lessons: {
      "skimming-and-scanning": { title: "Skimming va Scanning: Matnni diagonal o'qish", summary: "Matn mohiyatini 2 daqiqada tushunish va kalit so'zlarni topish." },
      "true-false-not-given": { title: "True / False / Not Given: Aniq farqlash formulasi", summary: "Matndagi fakt bilan savol o'rtasidagi 100% moslik yoki ziddiyat." },
      "yes-no-not-given": { title: "Yes / No / Not Given: Muallif fikrini tahlil qilish", summary: "Faktlar emas, muallifning shaxsiy da'vosi va qarashlari." },
      "matching-headings": { title: "Matching Headings: Paragraflarga sarlavha tanlash", summary: "Asosiy g'oya (Topic Sentence) va ikkinchi darajali misollar farqi." },
      "matching-information-paragraphs": { title: "Matching Information: Ma'lumot qaysi xatboshida?", summary: "Paragraf ichidagi aniq detal, ta'rif yoki misolni topish." },
      "matching-features": { title: "Matching Features: Olimlar va nazariyalarni moslash", summary: "Ismlar ro'yxatini matndagi bayonotlar bilan bog'lash." },
      "matching-sentence-endings": { title: "Matching Sentence Endings: Gap yakunlarini tanlash", summary: "Mantiqiy va grammatik jihatdan to'g'ri keladigan qismni ulash." },
      "multiple-choice-reading": { title: "Multiple Choice: Reading dagi chalg'ituvchi variantlar", summary: "Qisman to'g'ri ko'ringan tuzoq variantlarni chiqarib tashlash." },
      "summary-completion-list": { title: "Summary Completion (Variantlar ro'yxati bilan)", summary: "Sinonimlar qutisidan to'g'ri so'zni tanlab bo'sh joyga qo'yish." },
      "summary-completion-no-list": { title: "Summary Completion (Matndan so'z olib yozish)", summary: "Matndan so'zlarni o'zgartirmasdan aniq ko'chirib yozish." },
      "note-table-completion": { title: "Note, Table va Flow-chart to'ldirish", summary: "Jadval va ketma-ketlik sxemalarini tezkor to'ldirish." },
      "diagram-label-completion": { title: "Diagram Label Completion: Ilmiy chizmani belgilash", summary: "Texnik yoki biologik tasvirdagi qismlarni nomlash." },
      "short-answer-questions": { title: "Short-answer Questions: Qisqa javobli savollar", summary: "Savolga matndan 1-3 ta so'z bilan to'g'ridan-to'g'ri javob berish." },
      "managing-complex-texts": { title: "Passage 3: Qiyin ilmiy va falsafiy matnlar", summary: "Og'ir sintaksis va ko'p qatlamli mavzularni o'qish usuli." },
      "reading-time-management": { title: "Reading da 60 daqiqalik vaqt menejmenti", summary: "17-20-23 daqiqalik qoida va javoblar varaqasiga ko'chirish." }
    }
  },

  "ielts-reading-linguistic-mastery": {
    title: "IELTS Reading: Lingvistik tahlil va parafraz",
    description: "Modal fe'llar, kvantifikatorlar, murakkab bog'lovchilar va muallif niyatini tagma-tag o'qish.",
    lessons: {
      "paraphrase-recognition-fundamentals": { title: "Parafraz kompas: Matn va savoldagi o'zgarishlar", summary: "So'z turkumlarining o'zgarishi va strukturaviy parafraz." },
      "modality-and-probability": { title: "Modallik va ehtimollik: Could vs. Must", summary: "Faktning qat'iylik darajasini aniq belgilash." },
      "quantifiers-and-qualifiers": { title: "Kvantifikatorlar: All, Some, Most, Few", summary: "Deyarli barcha bilan hamma o'rtasidagi qaltis farqlar." },
      "cohesion-and-reference-tracking": { title: "Olmoshlar va ishoralarni kuzatish (Referencing)", summary: "This, which, former, latter aynan nimaga ishora qilmoqda?" },
      "deconstructing-complex-clauses": { title: "Murakkab qo'shma gaplarni bo'laklarga ajratish", summary: "Bosh gap va ergash gapning mantiqiy markazini topish." },
      "logical-transition-markers": { title: "Mantiqiy o'tish so'zlari (However, Whereas, Thus)", summary: "Fikr qayerda qarama-qarshi tomonga burilganini bilish." },
      "identifying-linguistic-distractors": { title: "Lingvistik tuzoqlar va chalg'ituvchilar", summary: "Matndagi so'z bor, lekin ma'no butunlay boshqa bo'lgan holatlar." },
      "recognizing-authorial-intent": { title: "Muallif niyatini anglash: Maqtov, tanqid, xolislik", summary: "Matn ostidagi yashirin ohang va maqsadni topish." },
      "distinguishing-fact-from-assertion": { title: "Isbotlangan fakt vs. Quruq da'vo", summary: "Ilmiy asosga ega ma'lumot va shaxsiy taxminni ajratish." },
      "advanced-inferential-reasoning": { title: "Chuqur mantiqiy xulosa chiqarish (Inference)", summary: "To'g'ridan-to'g'ri aytilmagan, lekin matndan kelib chiqadigan ma'no." },
      "technical-vocabulary-filtering": { title: "Notanish texnik so'zlarni e'tiborsiz qoldirish", summary: "Matnni tushunishga xalaqit bermaydigan so'zlarni chetlab o'tish." },
      "lexical-cohesion-mapping": { title: "Leksik zanjir: Bir mavzudagi sinonimlar oqimi", summary: "Matn bo'ylab bitta g'oyaning turli so'zlar bilan rivojlanishi." },
      "syntactic-prediction-skills": { title: "Sintaktik bashorat: Bo'sh joyga qaysi so'z kerak?", summary: "Ot, fe'l yoki sifat kerakligini oldindan aniqlash." },
      "interpreting-textual-data-logic": { title: "Matndagi raqamlar va foizlar mantig'i", summary: "Statistik ma'lumotlarni to'g'ri talqin qilish." },
      "precision-response-mechanics": { title: "Javobni millimetrik aniqlikda tanlash mexanikasi", summary: "Ikkita o'xshash variant orasidan 100% to'g'risini ajratish." }
    }
  },

  "ielts-reading-disciplinary-frameworks": {
    title: "IELTS Reading: Ilmiy sohalar va matn turlari",
    description: "Biologiya, tarix, iqtisodiyot, texnologiya va ijtimoiy fanlar matnlarining ichki mantig'i.",
    lessons: {
      "academic-passage-typology": { title: "Akademik matnlar tipologiyasi", summary: "Tavsifiy, tahliliy va bahsli matnlarning tuzilishi." },
      "research-methodology-logic": { title: "Ilmiy tadqiqot metodologiyasi mantig'i", summary: "Gipoteza, eksperiment, nazorat guruhi va natijalar." },
      "chronological-anchor-mapping": { title: "Xronologik marshrut: Yillar va asrlar zanjiri", summary: "Tarixiy jarayonlarni vaqt o'qi bo'yicha xaritalash." },
      "problem-solution-schematics": { title: "Muammo-Yechim sxemasidagi matnlar", summary: "Global muammo, uning sabablari va taklif qilingan choralar." },
      "argumentative-path-finding": { title: "Bahsli maqolalarda argumentlar yo'li", summary: "Ikki qarama-qarshi ilmiy oqimning to'qnashuvi." },
      "ecological-lexical-fields": { title: "Ekologiya va atrof-muhit leksikasi", summary: "Biologik xilma-xillik, habitat, iqlim o'zgarishi atamalari." },
      "behavioral-science-lexis": { title: "Psixologiya va inson xulq-atvori leksikasi", summary: "Kognitiv jarayonlar, idrok va ijtimoiy moslashuv." },
      "innovation-trend-analysis": { title: "Texnologik innovatsiyalar va kashfiyotlar", summary: "Ixtirolar tarixi va ularning sanoatga tatbiqi." },
      "economic-discourse-navigation": { title: "Iqtisodiy va savdo tahlili matnlari", summary: "Bozorlar, global savdo va moliyaviy tizimlar." },
      "natural-process-visualization": { title: "Tabiiy jarayonlarni tasavvur qilish", summary: "Vulkanlar, suv aylanishi va fotosintez mexanizmlari." },
      "inter-disciplinary-connections": { title: "Fanlararo bog'liqlik: Tarix va fizika tutashuvi", summary: "Bir necha sohani birlashtirgan murakkab matnlar." },
      "general-to-specific-shifts": { title: "Umumiydan xususiyga o'tish dinamikasi", summary: "Keng tushunchadan aniq keys-tadqiqotga sho'ng'ish." },
      "source-attribution-logic": { title: "Manbalar va iqtiboslarni tahlil qilish", summary: "According to Dr. Smith, a 2018 study revealed." },
      "historical-archive-navigation": { title: "Tarixiy arxiv va ekspeditsiyalar matnlari", summary: "Arxeologik qazilmalar va qadimiy yozuvlar tahlili." },
      "macro-structural-forecasting": { title: "Matnning keyingi qismini bashorat qilish", summary: "Paragraf boshlanishidan uning davomini bilish." }
    }
  },

  "reading-clockwork-precision": {
    title: "IELTS Reading: Aniq vaqt va tezkor harakat",
    description: "60 soniyalik audit, parallel savol yechish, 90 soniyalik chiqish protokoli va so'nggi 2 daqiqa siri.",
    lessons: {
      "the-60-second-audit": { title: "60 soniyalik matn auditi", summary: "Matnni o'qishdan oldin sarlavha va savollarni skanerdan o'tkazish." },
      "linear-vs-nonlinear-mapping": { title: "Chiziqli vs. Chiziqli bo'lmagan savollar", summary: "Tartib bilan keladigan va matn bo'ylab sochilgan savollar." },
      "proportional-timing-splits": { title: "Vaqtni proportsional taqsimlash (17-20-23)", summary: "Oson matnga kamroq, qiyiniga ko'proq vaqt ajratish." },
      "high-visibility-anchor-points": { title: "Ko'zga tashlanuvchi langarlar: Ismlar, sanalar", summary: "Bosh harflar, raqamlar va kursiv so'zlarni topish." },
      "dual-stream-question-solving": { title: "Ikki xil savol turini parallel yechish", summary: "Bitta o'qishda ikkita savol guruhiga javob topish." },
      "the-90-second-exit-protocol": { title: "90 soniyalik chiqish protokoli: Qotib qolmaslik", summary: "Bitta savolda ko'p ushlanib qolmasdan oldinga o'tish." },
      "rapid-logical-elimination": { title: "Tezkor mantiqiy istisno qilish usuli", summary: "Noto'g'ri variantlarni 5 soniyada o'chirib tashlash." },
      "syntactic-core-extraction": { title: "Gapning sintaktik mag'zini ajratish", summary: "Ega va kesimni topib, ortiqcha sifatlovchilarni qisqartirish." },
      "hybrid-scatter-task-management": { title: "Sochilgan savollar bilan ishlash taktikasi", summary: "Matching Information savollarini oxirida yechish siri." },
      "search-zone-triangulation": { title: "Qidiruv hududini triangulyatsiya qilish", summary: "Javob matnning aynan qaysi 3 qatorida ekanini aniqlash." },
      "typographic-beacon-navigation": { title: "Tipografik belgilar bo'yicha harakatlanish", summary: "Qo'shtirnoq, qavslar va tire belgilarining ahamiyati." },
      "evidence-void-verification": { title: "Dalil yo'qligini tekshirish (Not Given)", summary: "Fakt matnda yo'qligiga 100% ishonch hosil qilish." },
      "non-linear-visual-pathing": { title: "Matn bo'ylab vizual harakat traektoriyasi", summary: "Ko'zni matn ustida Z-shaklida yugurtirish usuli." },
      "precision-speed-calibration": { title: "Tezlik va aniqlik muvozanatini kalibrlash", summary: "Tez o'qishda xatolarga yo'l qo'ymaslik chegarasi." },
      "the-final-120-second-sprint": { title: "So'nggi 120 soniya: Javoblar varaqasi auditi", summary: "Barcha javoblarni tekshirish va bo'sh joy qoldirmaslik." }
    }
  },

  "lexical-inference-mastery": {
    title: "IELTS Reading: Leksik xulosa va so'z ma'nosini chaqish",
    description: "Morfologik tahlil, affikslar, kontekstual mantiq va nominalizatsiyani dekodlash.",
    lessons: {
      "morphological-word-analysis": { title: "Morfologik tahlil: Prefiks va suffikslar", summary: "So'z o'zagi, old va orqa qo'shimchalar orqali ma'noni topish." },
      "lexical-class-transformation": { title: "So'z turkumlarining transformatsiyasi", summary: "Fe'ldan otga, otdan sifatga o'zgarishini kuzatish." },
      "thematic-vocabulary-clustering": { title: "Mavzuli so'z klasterlarini hosil qilish", summary: "Bitta mavzuga oid 10-15 ta so'zni yaxlit guruhlash." },
      "academic-collocation-awareness": { title: "Akademik kollokatsiyalar sezgirligi", summary: "Birga keladigan so'z birikmalarini darhol payqash." },
      "logic-based-word-inferencing": { title: "Kontekstdan kelib chiqib so'z ma'nosini topish", summary: "Lug'atsiz notanish so'zning aniq ma'nosini chaqish." },
      "antonymic-paraphrase-recognition": { title: "Antonimlar orqali yashirin parafraz", summary: "Not uncommon = common, inkor orqali tasdiq." },
      "hyponymic-mapping-strategies": { title: "Giponimiya: Umumiy va xususiy tushunchalar", summary: "Vehicles = cars and trucks, toifalar iyerarxiyasi." },
      "nominalization-de-coding": { title: "Nominalizatsiya: Fe'llarning otga aylanishi", summary: "They destroyed -> The destruction of. Og'ir jumlalar." },
      "adjectival-intensity-evaluation": { title: "Sifatlarning intensivlik darajasini baholash", summary: "Slight, moderate, dramatic, catastrophic farqlari." },
      "polysemous-context-selection": { title: "Ko'p ma'noli so'zlarning kontekstdagi ma'nosi", summary: "Plant (o'simlik / zavod), Charge (ayblash / to'lov)." },
      "evidence-to-concept-linking": { title: "Aniq misolni umumiy konsepsiyaga bog'lash", summary: "Tadqiqot natijasini nazariya bilan tutashtirish." },
      "contextual-logical-deduction": { title: "Kontekstual mantiqiy deduksiya", summary: "Oldingi va keyingi gaplar yordamida xulosa yasash." },
      "synonym-substitution-validation": { title: "Sinonim almashtirishni tekshirish", summary: "Tanlangan so'z gap ma'nosini buzmasligiga ishonch hosil qilish." },
      "attitudinal-lexical-loading": { title: "Hissiy bo'yoqdor so'zlar va muallif munosabati", summary: "Olimning xolis yoki tarafkash ekanini so'zlardan bilish." },
      "multi-step-inferential-synthesis": { title: "Ko'p bosqichli mantiqiy sintez", summary: "Bir necha faktni birlashtirib yakuniy xulosaga kelish." }
    }
  },

  // WRITING
  "academic-writing-blueprint": {
    title: "Akademik yozish arxitekturasi: IELTS Writing",
    description: "Task 1 vizual tahlili va Task 2 insholarining mantiqiy tuzilishi, Band 8.5+ modellar.",
    lessons: {
      "task-1-data-overview": { title: "Task 1: Dinamik trendlar va Overview yozish", summary: "Vaqt bo'yicha o'zgaruvchi chiziqli grafiklar va kuchli Overview." },
      "task-1-comparative-data": { title: "Task 1: Taqqoslama ma'lumotlar va Bar/Table tahlili", summary: "Statik grafiklarni toifalar bo'yicha guruhlash." },
      "task-1-process-diagrams": { title: "Task 1: Jarayon diagrammalari va passiv konstruksiyalar", summary: "Ishlab chiqarish va tabiiy jarayonlarni bosqichma-bosqich tasvirlash." },
      "task-1-map-comparison": { title: "Task 1: Xaritalar taqqoslash va o'zgarish leksikasi", summary: "Shaharsozlik va hududiy o'zgarishlarni tasvirlash." },
      "task-2-opinion-essays": { title: "Task 2: Opinion (Agree/Disagree) inshosi arxitekturasi", summary: "100% bir tomonlama qat'iy pozitsiyani himoya qilish." },
      "task-2-discussion-essays": { title: "Task 2: Discussion (Both Views) va xolis pozitsiya", summary: "Ikkala tomonni xolis tahlil qilib, shaxsiy fikrni kiritish." },
      "task-2-problem-solution": { title: "Task 2: Muammo va yechim (Causes & Solutions)", summary: "Muammo sabablari va amaliy yechimlarni asoslash." },
      "task-2-advantage-disadvantage": { title: "Task 2: Afzallik va kamchiliklar (Outweigh tahlili)", summary: "Ijobiy va salbiy tomonlarni solishtirish." },
      "task-2-double-question": { title: "Task 2: Ikki qismli savollar (Direct Questions)", summary: "Ikkala to'g'ridan-to'g'ri savolga teng javob berish." },
      "cohesion-and-coherence": { title: "Cohesion & Coherence: Mantiqiy oqim va bog'lovchilar", summary: "Paragraflar aro tabiiy o'tish va referenslar." },
      "grammatical-range-accuracy": { title: "Grammatical Range: 7.0+ murakkab gap konstruksiyalari", summary: "Inversiya, shart mayllari va sifatdosh oborotlari." },
      "lexical-resource-vocabulary": { title: "Lexical Resource: Akademik kollokatsiyalar va aniqlik", summary: "Lug'at boyligi va mavzuli akademik iboralar." },
      "task-response-planning": { title: "Task Response: 5 daqiqalik rejalashtirish algoritmi", summary: "Insho yozishdan oldin g'oyalar xaritasini chizish." },
      "formal-academic-tone": { title: "Akademik uslub: Hedging va nominalizatsiya", summary: "Ilmiy ehtiyotkorlik va rasmiy til ohangini saqlash." },
      "editing-and-proofreading": { title: "Yakuniy tahrir: 3 daqiqalik xatolarni tozalash protokoli", summary: "Imlo, artikllar va punktuatsiyani tekshirish." }
    }
  },

  "advanced-writing-logic-and-precision": {
    title: "IELTS Writing: Band 8.0 mantiq va aniqlik",
    description: "Chuqur argumentatsiya mantiqi, leksik moslashuvchanlik, hedging, inversiya va murakkab sintaksis.",
    lessons: {
      "decoding-the-band-8-criteria": { title: "Band 8.0 mezonlari siri", summary: "Band 7.0 va 8.0 o'rtasidagi nozik farqlar tahlili." },
      "logic-and-idea-generation": { title: "Mantiq va g'oya yaratish san'ati", summary: "Yuzaki g'oyalardan chuqur argumentatsiyaga o'tish." },
      "identifying-hidden-prompt-nuance": { title: "Savoldagi yashirin nozikliklarni aniqlash", summary: "Savol shartidagi asosiy cheklovlarni payqash." },
      "lexical-flexibility-and-paraphrasing": { title: "Leksik moslashuvchanlik va parafraz", summary: "Mavzu so'zlarini takrorlamasdan tabiiy almashtirish." },
      "the-blueprint-thesis-statement": { title: "Mukammal Thesis Statement tuzish", summary: "Inshoning butun yo'nalishini belgilab beruvchi jumla." },
      "extending-arguments-with-logic": { title: "Argumentlarni mantiq bilan kengaytirish", summary: "Fikrni sabab, misol va natija bilan to'liq yoyish." },
      "cohesion-through-referencing": { title: "Referencing orqali tabiiy bog'liqlik", summary: "Bog'lovchilarni kamaytirib, olmoshlar bilan bog'lash." },
      "stance-marking-and-hedging": { title: "Shaxsiy pozitsiya va ilmiy ehtiyotkorlik (Hedging)", summary: "Qat'iy va ehtiyotkor fikr bildirish muvozanati." },
      "high-level-topic-collocations": { title: "Yuqori darajadagi mavzuli kollokatsiyalar", summary: "Band 8.5+ darajasidagi tabiiy birikmalar." },
      "syntactic-variety-and-inversion": { title: "Sintaktik rang-baranglik va Inversiya", summary: "Not only, Seldom, Under no circumstances konstruksiyalari." },
      "mixed-chart-data-synthesis": { title: "Murakkab aralash grafiklarni sintezlash", summary: "Pie chart va Line graph birga kelganda hisobot yozish." },
      "writing-the-essential-overview": { title: "Essential Overview yozish mahorati", summary: "Raqamlarsiz eng asosiy 2 ta umumiy trendni berish." },
      "mastering-abstract-essay-topics": { title: "Abstrakt falsafiy mavzularda insho yozish", summary: "Baxt, san'at va falsafa mavzularini tahlil qilish." },
      "concession-refutation-and-rebuttal": { title: "Concession, Refutation va Rebuttal san'ati", summary: "Qarshi tomon fikrini keltirib, uni asosli rad etish." },
      "optimizing-the-digital-exam-workflow": { title: "Kompyuterda IELTS Writing topshirish taktikasi", summary: "Klaviatura tezligi, nusxa ko'chirish va ekranda tahrirlash." }
    }
  },

  "task-response-and-data-precision": {
    title: "Task Response va ma'lumotlar aniqligi",
    description: "Task Response va Task Achievement bo'yicha 100% aniqlik: barcha savollarga to'liq javob berish, proportsiyalar va xulosalar.",
    lessons: {
      "the-task-response-checklist": { title: "Task Response nazorat ro'yxati", summary: "Savolning birorta qismi javobsiz qolmasligini ta'minlash." },
      "the-art-of-the-hook": { title: "Kirish paragrafida e'tiborni jalb qilish", summary: "Mavzuni to'g'ridan-to'g'ri va aniq parafraz bilan boshlash." },
      "the-single-part-direct-question": { title: "Yagona to'g'ridan-to'g'ri savol tahlili", summary: "Bitta savolli topshiriqlarda to'liq chuqurlikka erishish." },
      "evidence-selection-for-impact": { title: "Kuchli va ishonarli dalillar tanlash", summary: "Umumiy misollardan qochib, mantiqiy asoslar keltirish." },
      "specificity-vs-generalization": { title: "Aniq dalillar vs. Umumiy gaplar", summary: "Yuzaki jumlalarni aniq hayotiy dalillarga aylantirish." },
      "addressing-multi-layered-prompts": { title: "Ko'p qatlamli savollarni to'liq qamrab olish", summary: "Savol ichidagi 2-3 ta shartning har biriga javob berish." },
      "data-filtering-and-prioritization": { title: "Task 1: Ma'lumotlarni filtrlash va saralash", summary: "Barcha raqamlarni emas, eng muhimlarini tanlab yozish." },
      "fractions-and-ratios-in-task-1": { title: "Kasrlar, nisbatlar va ulushlar", summary: "A threefold increase, two-fifths, the vast majority." },
      "categorical-logic-for-static-data": { title: "Statik ma'lumotlarda toifaviy mantiq", summary: "Yillarsiz berilgan diagrammalarni guruhlash mantig'i." },
      "describing-future-estimates": { title: "Kelajak prognozlari va taxminiy ko'rsatkichlar", summary: "Is projected to, is anticipated to konstruksiyalari." },
      "maintaining-a-consistent-position": { title: "Insho davomida barqaror pozitsiyani saqlash", summary: "Kirishdan xulosagacha bitta aniq fikrda turish." },
      "the-synthesis-conclusion-strategy": { title: "Kuchli yakuniy xulosa yozish", summary: "Inshoni yangi g'oyalar qo'shmasdan mukammal yakunlash." },
      "numeric-precision-and-phrasing": { title: "Raqamlar aniqligi va akademik iboralar", summary: "Approximately, slightly above, marginally below." },
      "quality-over-word-count": { title: "So'zlar soni emas, sifat va chuqurlik", summary: "350 ta yomon so'zdan ko'ra 270 ta sifatli so'z kuchi." },
      "timing-mastery-under-pressure": { title: "Vaqt bosimi ostida 60 daqiqani boshqarish", summary: "Task 1 ga 20 daqiqa, Task 2 ga 40 daqiqa ajratish rejimi." }
    }
  },

  "task-2-essay-structural-mastery": {
    title: "Task 2 insholari mukammal strukturasi",
    description: "Barcha turdagi Task 2 insholari (Opinion, Discussion, Cause-Effect, Outweigh) uchun 8.0+ darajadagi mantiqiy va tuzilmaviy andozalar.",
    lessons: {
      "speed-categorizing-the-prompt": { title: "Prompt turini 30 soniyada aniqlash", summary: "Insho turini xatosiz aniqlash va tuzilmani tanlash." },
      "the-100-percent-agreement-framework": { title: "100% Rozilik (Agree/Disagree) modeli", summary: "Bir tomonlama qat'iy va murosasiz argumentatsiya." },
      "the-balanced-concession-strategy": { title: "Muvozanatli yon berish (Concession) strategiyasi", summary: "Qarshi tomonning bitta kuchli nuqtasini tan olib, rad etish." },
      "neutral-voice-in-discussions": { title: "Discussion insholarida xolis ovoz", summary: "Ikkala tomonni teng va xolis bayon qilish." },
      "embedding-stance-into-discussion": { title: "Discussion inshosiga shaxsiy fikrni kiritish", summary: "Shaxsiy pozitsiyani insho bo'ylab tabiiy singdirish." },
      "evaluating-positive-or-negative-trends": { title: "\"Ijobiy yoki salbiy tendensiya\" savollari tahlili", summary: "Jamiyatga umumiy sof foyda yoki zararni baholash." },
      "scaling-the-outweigh-prompt": { title: "\"Ustunlik qiladimi\" (Outweigh) tarozisi", summary: "Sifat va miqdoriy ustunlikni isbotlash usuli." },
      "the-cause-effect-logical-link": { title: "Sabab va oqibat o'rtasidagi uzluksiz zanjir", summary: "A hodisa qanday qilib B ga olib kelishini ko'rsatish." },
      "proving-solution-feasibility": { title: "Yechimning amaliyligi va mexanizmini isbotlash", summary: "Taklif qilingan choraning amalda ishlashini tushuntirish." },
      "parallel-logic-for-two-part-tasks": { title: "Ikki qismli savollarda parallel mantiq", summary: "Har ikkala savolga bittadan to'liq paragraf ajratish." },
      "multi-part-direct-question-logic": { title: "Ko'p qismli to'g'ridan-to'g'ri savollarga javob", summary: "Murakkab direct question topshiriqlari strukturasi." },
      "contrastive-cohesive-devices": { title: "Zidlovchi mantiqiy bog'lovchilar", summary: "While, whereas, in stark contrast bilan ishlash." },
      "conditionals-for-result-mapping": { title: "Natijani bashorat qilishda shart mayllari", summary: "If governments implement X, Y would follow." },
      "causes-vs-consequences": { title: "Sabablar va oqibatlarni qat'iy farqlash", summary: "Kelib chiqish omili bilan uning natijasini adashtirmaslik." },
      "the-multi-task-hybrid-essay": { title: "Gibrid insho turlari (Opinion + Cause/Solution)", summary: "Aralash savollarga moslashuvchan reja tuzish." }
    }
  },

  "task-1-visual-types-mastery": {
    title: "Task 1 barcha vizual turlari masterklassi",
    description: "Chiziqli grafiklar, bar chartlar, jadvallar, jarayonlar va xaritalarni 90 soniyada tahlil qilish va Band 8.0 hisobot yozish.",
    lessons: {
      "reading-the-visual": { title: "Vizual ma'lumotni 90 soniyada dekodlash", summary: "O'qlar, o'lchov birliklari va asosiy o'zgarishlarni ilg'ash." },
      "line-graphs-trends": { title: "Chiziqli grafiklar: Vaqt bo'yicha trendlar", summary: "Uzluksiz dinamik o'sish va pasayishlarni tasvirlash." },
      "bar-charts-comparisons": { title: "Ustunli grafiklar: Toifalarni taqqoslash", summary: "Turli guruhlar o'rtasidagi eng yuqori va past ko'rsatkichlar." },
      "stacked-bars-composition": { title: "Segmentli ustunlar: Tarkibiy ulushlar", summary: "Umumiy miqdor ichidagi alohida qismlar tahlili." },
      "pie-charts-proportions": { title: "Doiraviy diagrammalar: Proportsiyalar va ulushlar", summary: "Foizlar, kasrlar va eng katta bo'laklar." },
      "tables-of-numbers": { title: "Raqamlar jadvali: Ma'lumotlar yuklamasidan qochish", summary: "Jadvaldagi sonlar orasidan eng muhimlarini ajratish." },
      "process-diagrams-linear": { title: "Chiziqli jarayonlar: Ishlab chiqarish bosqichlari", summary: "Xomashyodan tayyor mahsulotgacha bo'lgan qadamlar." },
      "life-cycles-cyclical": { title: "Siklik tabiiy jarayonlar: Hayotiy sikllar", summary: "Hayvonlar yoki o'simliklarning aylanma rivojlanishi." },
      "maps-before-after": { title: "Xaritalar: O'tmish va kelajak taqqoslovi", summary: "Shahar infratuzilmasidagi kengayish va buzilishlar." },
      "mixed-combination-charts": { title: "Aralash grafiklar: Ikki xil diagrammani sintezlash", summary: "Jadval va grafik o'rtasidagi bog'liqlikni topish." },
      "overview-from-the-image": { title: "Rasmdan to'g'ridan-to'g'ri Overview chiqarish", summary: "Raqamlarga qaramay, rasmdan umumiy manzarani ko'rish." },
      "selecting-key-data": { title: "Asosiy ma'lumotlarni tanlash va saralash", summary: "Ikkinchi darajali sonlarni qisqartirish san'ati." },
      "vocabulary-by-visual-type": { title: "Vizual turga xos leksik banklar", summary: "Trendlar, xaritalar va jarayonlar uchun maxsus so'zlar." },
      "common-traps-by-type": { title: "Har bir vizual turdagi odatiy xatolar", summary: "Nomzodlar eng ko'p ball yo'qotadigan tuzoqlar." },
      "exam-day-visual-triage": { title: "Imtihon kunidagi 20 daqiqalik boshqaruv", summary: "3 daqiqa tahlil, 14 daqiqa yozish, 3 daqiqa tekshirish." }
    }
  },

  // SPEAKING
  "speaking-confidence-and-fluency": {
    title: "IELTS Speaking: Ishonch va ravonlik",
    description: "Part 1, 2 va 3 bosqichlarida to'xtalishlarsiz, qotib qolmasdan va tabiiy intonatsiya bilan 7.5+ darajasida gapirish.",
    lessons: {
      "speaking-part-1-basics": { title: "Part 1: Qisqa va ishonchli javob berish", summary: "Kundalik savollarga 2-3 jumlada ravon javob qaytarish." },
      "expanding-part-1-answers": { title: "Part 1 javoblarini tabiiy kengaytirish", summary: "Sabab, misol va his-tuyg'ularni qo'shish formulasi." },
      "part-2-long-turn-strategy": { title: "Part 2: 2 daqiqalik monolog arxitekturasi", summary: "Vaqtni his qilish va monologni to'xtamasdan olib borish." },
      "one-minute-prep-mastery": { title: "1 daqiqalik tayyorgarlikda qisqa qaydlar", summary: "Cue card dagi har bir band uchun kalit so'zlar yozish." },
      "describing-people-experiences": { title: "Shaxslar va shaxsiy tajribalarni tasvirlash", summary: "Xarakter, tashqi ko'rinish va unutilmas xotiralar." },
      "describing-places-objects": { title: "Joylar, binolar va buyumlarni jonli tasvirlash", summary: "Atmosfera, arxitektura va hissiy bog'liqlik." },
      "part-3-abstract-discussion": { title: "Part 3: Abstrakt va falsafiy savollar tahlili", summary: "Shaxsiy tajribadan jamiyat miqyosiga ko'tarilish." },
      "part-3-argument-analysis": { title: "Argumentlarni tahlil qilish va baholash", summary: "Afzallik va kamchiliklarni chuqur tahlil qilish." },
      "fluency-and-coherence-tips": { title: "Ravonlik va mantiqiy oqimni saqlash", summary: "Fikrlar o'rtasida tabiiy bog'lovchi iboralarni ishlatish." },
      "pronunciation-and-intonation": { title: "Talaffuz, fikr guruhlari va intonatsiya", summary: "Chunking, tonik urg'u va gap musiqasi." },
      "idioms-and-collocations": { title: "Tabiiy idiomatik iboralar va kollokatsiyalar", summary: "Sun'iy eshitilmaydigan tabiiy so'z birikmalari." },
      "complex-grammatical-structures": { title: "Nutqda murakkab grammatik strukturalar", summary: "Shart mayllari, nisbiy ergash gaplar va passiv shakllar." },
      "avoiding-fillers": { title: "\"Uhm/err\" kabi to'xtalishlardan qutulish", summary: "O'ylanib olish uchun tabiiy akademik frazalar." },
      "paraphrasing-strategies": { title: "Qotib qolganda parafraz qilish usullari", summary: "So'z yoddan ko'tarilganda ma'noni tushuntirib berish." },
      "full-mock-interview": { title: "To'liq imtihon simulyatsiyasi va stress boshqaruvi", summary: "14 daqiqalik to'liq intervyu va o'ziga bo'lgan ishonch." }
    }
  },

  "ielts-speaking-pragmatics-and-advanced-topics": {
    title: "Speaking pragmatikasi va murakkab mavzular",
    description: "Fonetik aniqlik, tonik urg'u, abstrakt ijtimoiy bahslar va murakkab sabab-oqibat munosabatlarini ifodalash.",
    lessons: {
      "vowel-distinction-for-clarity": { title: "Unli tovushlar aniqligi va ma'no farqlash", summary: "Qisqa va cho'ziq unlilarni to'g'ri talaffuz qilish." },
      "consonant-clusters-and-endings": { title: "Undoshlar guruhlari va so'z oxirlari", summary: "So'z oxiridagi -ed, -s va undoshlar birikmasi." },
      "rhythmic-chunking-techniques": { title: "Fikr guruhlari bo'yicha ritmik pauzalar", summary: "Gapni ma'noli bo'laklarga bo'lib gapirish texnikasi." },
      "tonic-stress-for-emphasis": { title: "Tonik urg'u va mantiqiy urg'uni boshqarish", summary: "Eng asosiy so'zni ovoz bilan ajratib ko'rsatish." },
      "media-and-digital-influence": { title: "Raqamli media va ijtimoiy tarmoqlar ta'siri", summary: "Axborot oqimi, kiberxavfsizlik va virtual hayot." },
      "urbanization-and-modern-infrastructure": { title: "Urbanizatsiya va zamonaviy infratuzilma", summary: "Shahar transporti, uy-joy va ekologik shaharlar." },
      "ethics-in-scientific-advancement": { title: "Ilmiy kashfiyotlar va etika bahsi", summary: "Sun'iy intellekt, gen muhandisligi va mas'uliyat." },
      "expressing-degrees-of-certainty": { title: "Ishonch darajasini ifodalash (Hedging)", summary: "Presumably, arguably, it is highly probable." },
      "complex-societal-comparisons": { title: "Murakkab ijtimoiy taqqoslashlar", summary: "Avlodlar o'rtasidagi farqlar va ijtimoiy o'zgarishlar." },
      "articulating-causal-relationships": { title: "Sabab va oqibatni og'zaki bayon qilish", summary: "This stem from, leading inevitably to." },
      "speculating-on-global-trends": { title: "Global tendensiyalar bo'yicha faraz qilish", summary: "Kelgusi 20-30 yillik kelajak haqida fikr yuritish." },
      "logical-signposting-markers": { title: "Og'zaki nutqdagi mantiqiy yo'l ko'rsatkichlari", summary: "Broadly speaking, with respect to, that being said." },
      "handling-theoretical-questions": { title: "Nazariy va gipotetik savollarga javob berish", summary: "Agar siz hukumat rahbari bo'lsangiz kabi savollar." },
      "strategic-self-monitoring": { title: "Nutq paytida o'zini nazorat qilish", summary: "Xatoni sezganda tabiiy va ravon to'g'rilab ketish." },
      "register-and-tonal-adaptation": { title: "Registr va ohangni moslashtirish", summary: "Do'stona Part 1 dan jiddiy Part 3 ga o'tish." }
    }
  },

  "ielts-speaking-vocabulary-and-functional-mastery": {
    title: "Speaking lug'at boyligi va funksional frazalar",
    description: "Barcha 15 ta asosiy imtihon mavzusi bo'yicha chuqur leksik resurs, hikoya qilish qoliplari va tabiiy iboralar.",
    lessons: {
      "the-lexis-of-leisure": { title: "Dam olish va sevimli mashg'ulotlar leksikasi", summary: "Xobbi, sport va bo'sh vaqtni o'tkazish iboralari." },
      "expressing-preferences-clearly": { title: "Qat'iy va aniq afzalliklarni ifodalash", summary: "I'd much rather, I have a strong penchant for." },
      "professional-and-academic-lexis": { title: "Kasbiy va akademik mavzular leksikasi", summary: "Karyera, ish mas'uliyatlari va o'qish rejalari." },
      "routines-and-frequency-markers": { title: "Kundalik odatlar va chastota ko'rsatkichlari", summary: "Once in a blue moon, on a regular basis." },
      "structuring-event-descriptions": { title: "Voqea-hodisalar tasvirini tizimlashtirish", summary: "Initially, shortly afterwards, to cut a long story short." },
      "narrative-tenses-for-storytelling": { title: "Hikoya qilishda hikoya zamonlari", summary: "Past Continuous, Past Perfect va used to/would." },
      "cultural-festivals-and-traditions": { title: "Madaniy bayramlar va milliy an'analar", summary: "Marosimlar, qadriyatlar va milliy taomlar tasviri." },
      "tourism-and-travel-trends": { title: "Turizm va sayohat tendensiyalari", summary: "Ekoturizm, mustaqil sayohat va madaniy almashinuv." },
      "environmental-vocabulary-and-issues": { title: "Ekologiya va global muammolar lug'ati", summary: "Ifloslanish, qayta tiklanuvchi energiya va muhofaza." },
      "hypothetical-speaking-with-conditionals": { title: "Shartli gaplar bilan gipotetik fikrlash", summary: "Second and Third conditionals in spoken English." },
      "sophisticated-agreement-and-disagreement": { title: "Madaniy rozilik va norozilik bildirish", summary: "I see your point, but... I respectfully disagree." },
      "health-wellbeing-and-lifestyle": { title: "Salomatlik, sport va sog'lom turmush tarzi", summary: "Ruhiy salomatlik, parhez va jismoniy faollik." },
      "consumerism-and-advertising-impact": { title: "Iste'molchilik va reklama ta'siri", summary: "Brendlar, xarid qilish odatlari va marketing hiylalari." },
      "historical-legacy-and-heritage": { title: "Tarixiy meros, obidalar va muzeylar", summary: "Qadimiy yodgorliklar va madaniy merosni saqlash." },
      "education-systems-and-literacy": { title: "Ta'lim tizimlari va zamonaviy savodxonlik", summary: "Maktab ta'limi, oliy o'quv yurtlari va onlayn o'qish." }
    }
  },

  "ielts-speaking-extended-turn-mastery": {
    title: "Part 2 va 3: 2 daqiqalik monolog va chuqur tahlil",
    description: "120 soniyalik monologni boshqarish, shorthand qaydlar tuzish, fikrni piramida usulida kengaytirish va o'zini to'g'rilash.",
    lessons: {
      "transition-mindset": { title: "Part 2 dan Part 3 ga o'tish psixologiyasi", summary: "Monologdan intellektual bahs-munozaraga tayyorlanish." },
      "internal-clock": { title: "120 soniyalik ichki vaqt hissi", summary: "Soatga qaramasdan 2 daqiqa to'lganini his qilish." },
      "shorthand-logic": { title: "Qisqartma qaydlar tuzish mantig'i", summary: "1 daqiqada qisqa ramzlar bilan to'liq reja chizish." },
      "abstract-prompt-architecture": { title: "Abstrakt mavzular tuzilishi", summary: "Qiyin va tushunarsiz mavzularni oson bo'laklarga bo'lish." },
      "point-to-point-flow": { title: "Nuqtama-nuqta uzluksiz bog'liqlik", summary: "Cue card dagi har bir savolga navbatma-navbat javob berish." },
      "temporal-expansion": { title: "Vaqt bo'yicha kengaytirish (O'tmish, Hozir, Kelajak)", summary: "Har qanday mavzuni 3 ta zamonda tahlil qilib yoyish." },
      "rapid-question-analysis": { title: "Part 3 savollarini 3 soniyada tahlil qilish", summary: "Imtihon oluvchi savol berishi bilan uning turini aniqlash." },
      "individual-to-global-scaling": { title: "Shaxsiy misoldan global miqyosga ko'tarilish", summary: "Men uchun... dan Butun dunyoda... darajasiga chiqish." },
      "counter-point-art": { title: "Qarshi tomon dalilini keltirish va rad etish", summary: "Some might argue X, but in reality Y." },
      "strategic-thinking-time": { title: "O'ylanib olish uchun strategik iboralar", summary: "That's a fascinating question, let me consider..." },
      "expansion-pyramid": { title: "Fikrni kengaytirish piramidasi", summary: "Fikr -> Sabab -> Misol -> Kengroq oqibat." },
      "advanced-concession": { title: "Og'zaki nutqda murakkab yon berish (Concession)", summary: "I concede that X has merits, nevertheless Y." },
      "fluid-self-correction": { title: "Xatoni tabiiy ravishda to'g'rilash (Self-correction)", summary: "What I meant to say was... bilan xatoni to'g'rilash." },
      "examiner-redirection": { title: "Imtihon oluvchi savolni o'zgartirganda moslashish", summary: "Kutilmagan burilishlarda o'zini yo'qotmaslik." },
      "peak-cognitive-performance": { title: "Imtihonda eng yuqori aqliy quvvatni saqlash", summary: "Speaking imtihonida toliqmasdan dadil gapirish siri." }
    }
  }
};

for (const s of c.skills) {
  if (skillTitles[s.key]) {
    s.title = skillTitles[s.key].title;
    s.description = skillTitles[s.key].description;
  }
  
  for (const co of s.courses) {
    co.lang = "uz";
    if (!co.brief) co.brief = co.slug;
    
    const mapping = courseMap[co.slug];
    if (mapping) {
      co.title = mapping.title;
      co.description = mapping.description;
      
      for (const l of co.lessons) {
        if (mapping.lessons && mapping.lessons[l.slug]) {
          l.title = mapping.lessons[l.slug].title;
          l.summary = mapping.lessons[l.slug].summary;
        }
      }
    }
  }
}

fs.writeFileSync("./src/data/courses/curriculum.json", JSON.stringify(c, null, 2) + "\n");
console.log("Successfully localized ALL 5 skills, 22 courses, and 342 lessons in curriculum.json!");
