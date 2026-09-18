import { savePackage } from "./builder-helper.mjs";

const lessons = {};
const sources = {};

// Helper to make paragraphs
const p = (text) => ({ kind: "paragraph", text });
const h = (text) => ({ kind: "heading", text });

// -----------------------------------------------------------------------------
// Lesson 1: autonomous-vs-private-universities (13 min, 1235-1755 words)
// -----------------------------------------------------------------------------
lessons["autonomous-vs-private-universities"] = [
  p("Singapurning yaltiroq reklama risolalarida barcha oliy o’quv yurtlari bir xil qulaylik va nufuz bilan taqdim etiladi, ammo bu kichik orol davlatida oliy ta’lim qonunan ikkita bir-biriga mutlaqo o’xshamaydigan sektorga ajratilgan. Birinchi toifa — davlat tomonidan to’liq moliyalashtiriladigan 6 ta avtonom universitet bo’lib, ularning diplomlari Singapur hukumati va butun dunyo mehnat bozorida eng yuqori darajada tan olinadi. Ikkinchi toifa — xususiy ta’lim institutlari (PEI) bo’lib, ular tijorat asosida ishlaydi va aksariyat hollarda o’z nomidan emas, balki Buyuk Britaniya yoki Avstraliyadagi chet el universitetlari nomidan diplom beradi. O’zbekistonlik o’quvchi va ota-onalar ko’pincha ushbu ikki tizim orasidagi tub farqni anglamasdan, xususiy kollejlarga Singapur davlat universiteti deb adashib hujjat topshiradilar."),
  h("Oltita avtonom davlat universiteti nima uchun alohida maqomga ega"),
  p("Singapur Ta’lim vazirligi (Ministry of Education — MOE) tomonidan moliyalashtiriladigan va bevosita nazorat qilinadigan 6 ta muassasa avtonom universitetlar (Autonomous Universities — AU) deb ataladi. Bular: National University of Singapore (NUS), Nanyang Technological University (NTU), Singapore Management University (SMU), Singapore University of Technology and Design (SUTD), Singapore Institute of Technology (SIT) hamda Singapore University of Social Sciences (SUSS). Ushbu oliygohlar o’z mustaqil nizomi, ulkan ilmiy-tadqiqot byudjeti va qat’iy saralash tizimiga ega. Ularning dasturlari Singapur parlamenti qonunlari bilan himoyalangan va har bir bitiruvchining diplomi davlat reyestrida rasman qayd etiladi."),
  p("Ushbu oltita universitetning yana bir muhim afzalligi — xalqaro talabalar uchun davlat tomonidan taqdim etiladigan subsidiyalar (MOE Tuition Grant) mavjudligidir. Davlat eng iqtidorli yoshlarni mamlakatga jalb qilish uchun kontrakt to’lovining yarmidan ko’pini qoplaydi. Shu sababli, bu oliygohlarga kirish o’ta raqobatli bo’lib, faqat maktab baholari emas, balki xalqaro olimpiadalar, SAT testlari va yuqori IELTS ballari talab qilinadi. Dunyo reytinglarida NUS va NTU muntazam ravishda top-15 talikda joylashib kelmoqda."),
  p("Avtonom universitetlarda tahsil olayotgan talabalar Singapur Immigratsiya va nazorat-o’tkazish punktlari boshqarmasi (Immigration & Checkpoints Authority — ICA) tomonidan maxsus toifadagi talaba ruxsatnomasi (Student’s Pass) bilan ta’minlanadi. Ushbu ruxsatnoma dars vaqtida haftasiga 16 soatgacha, ta’til davrida esa to’liq stavkada qonuniy ishlash huquqini beradi. Shuningdek, o’qishni tamomlagach, bitiruvchiga 1 yillik Uzoq muddatli tashrif ruxsatnomasi (Long-Term Visit Pass — LTVP) beriladi, bu esa Singapurda qolib rasmiy ish topish imkonini yaratadi."),
  h("Xususiy ta’lim institutlari (PEI) va EduTrust sertifikati"),
  p("Singapurda yuzlab xususiy kollej va akademiyalar mavjud bo’lib, ular SkillsFuture Singapore (SSG) agentligi huzuridagi Xususiy ta’lim qo’mitasi (Committee for Private Education — CPE) tomonidan ro’yxatga olinadi. Xususiy muassasalarga o’zlarining mustaqil bakalavr yoki magistr darajalarini berish huquqi berilmagan. Ular Buyuk Britaniya, Avstraliya yoki AQSHdagi o’rta darajadagi universitetlarning o’quv rejasini litsenziyalab oladi va tashqi hamkor universiteti (partner university) nomidan daraja taqdim etadi."),
  p("Chet ellik talabalar uchun xususiy sektorda eng asosiy xavfsizlik mezoni bu EduTrust sertifikatidir. Singapur qonunchiligiga ko’ra, faqat EduTrust Star yoki EduTrust 4-Year maqomiga ega bo’lgan xususiy muassasalargina Immigratsiya xizmati (ICA) orqali xorijiy talabalarga Student’s Pass viza ruxsatnomasini rasmiylashtirib bera oladi. Agar kollej faqat EduTrust Provisional (vaqtinchalik 1 yillik) maqomida bo’lsa yoki EduTrust litsenziyasidan mahrum qilingan bo’lsa, u yerga qabul qilingan chet ellik talaba viza ololmaydi yoki o’qish jarayonida kollej yopilib ketishi xavfi ostida qoladi."),
  p("EduTrust tizimi muassasaning moliyaviy barqarorligi, o’qituvchilar malakasi, o’quv xonalari standarti va talabalarning to’lagan kontrakt pullarini sug’urtalash (Fee Protection Scheme — FPS) tizimini tekshiradi. Ammo eng muhim jihat shundaki, hatto EduTrust 4-Year sertifikatiga ega bo’lgan eng nufuzli xususiy kollej ham (masalan, SIM GE, Kaplan, PSB Academy, MDIS) talabalarga o’qish davomida ishlash huquqini bera olmaydi va davlat Tuition Grant subsidiyasini taqdim eta olmaydi."),
  {
    kind: "compare",
    doTitle: "Avtonom universitetlar (NUS, NTU, SMU)",
    doItems: [
      "MOE tomonidan to’liq moliyalashtiriladigan mustaqil davlat oliygohi",
      "MOE Tuition Grant orqali 50% gacha davlat subsidiyasi mavjud",
      "Dars vaqtida haftasiga 16 soat qonuniy ishlash huquqi beriladi",
      "O’qishni bitirgach 1 yillik LTVP ish qidirish vizasi kafolatlanadi"
    ],
    dontTitle: "Xususiy institutlar (PEI / Kollejlar)",
    dontItems: [
      "CPE litsenziyasiga ega bo’lgan tijorat ta’lim kompaniyasi",
      "Davlat subsidiyasi yo’q, kontrakt to’liq to’lanadi",
      "Qonun bo’yicha talabalarga ishlash qat’iyan taqiqlangan",
      "Diplom Singapur emas, Buyuk Britaniya yoki Avstraliya kolleji nomidan beriladi"
    ]
  },
  h("Nega agentliklar xususiy kollejlarni tiqishtiradi"),
  p("O’zbekistondagi konsalting firmalari va o’quv agentliklarining Singapur bo’yicha reklama kampaniyalarini kuzatsangiz, ularning 95 foizi xususiy kollejlarni maqtab ko’rsatadi. Buning sababi juda oddiy va tijoriydir: davlat avtonom universitetlari (NUS, NTU) xususiy agentliklarga talaba olib kelgani uchun hech qanday vositachilik komissiyasi to’lamaydi. Ular arizalarni faqat o’zlarining rasmiy portali orqali to’g’ridan-to’g’ri qabul qiladi. Aksincha, xususiy institutlar har bir jalb qilingan talabaning birinchi yillik kontrakt to’lovidan 15 foizdan 25 foizgacha bo’lgan katta summani agentlikka mukofot sifatida o’tkazib beradi."),
  p("Natijada, agentliklar IELTS 5.5 olgan abituriyentga 'Singapurda o’qish va kafolatlangan ish' va’dasini berib, uni xususiy kollejga kiritadi. Talaba Singapurga borgach, diplom aslida chet elniki ekanini, qonun bo’yicha ishlash huquqi yo’qligini va davlat subsidiyalari bu yerda ishlamasligini bilib oladi. Shu sababli, biror o’quv yurtini tanlashdan oldin uning rasmiy CPE reyestridagi holatini shaxsan tekshirish shart."),
  p("Ko’plab xususiy kollejlar talabalarga 'twinning' yoki transfer dasturlarini taklif qiladi: 2 yil Singapurda o’qib, keyingi 1 yilni Buyuk Britaniyada tamomlash mumkin deb aytiladi. Ammo amalda Buyuk Britaniya vizasi uchun talabaning O’zbekistondagi ota-onasi yana qo’shimcha bank hisoboti va viza talablarini bajarishi kerak bo’ladi, buni esa agentlik shartnoma imzolash paytida hech qachon ochiq tushuntirmaydi."),
  {
    kind: "table",
    head: ["Ko’rsatkich", "Avtonom universitet (AU)", "Xususiy institut (PEI)", "Manba va qoida"],
    rows: [
      ["Muassasa maqomi", "Davlat avtonom universiteti", "Tijorat ta’lim muassasasi", "MOE Singapore (2024–2026)"],
      ["Davlat granti", "MOE Tuition Grant (50% chegirma)", "Mavjud emas", "tg.moe.gov.sg"],
      ["Diplom beruvchi", "Singapurning o’z universiteti", "Xorijiy hamkor oliygoh", "CPE EduTrust Directory"],
      ["Ishlash huquqi", "Haftasiga 16 soatgacha ruxsat", "Mutlaqo taqiqlangan", "MOM Employment Act"],
      ["Agentlik komissiyasi", "0 dollar (to’lanmaydi)", "15–25% kontrakt to’lovidan", "Bozor amaliyoti 2026"]
    ],
    caption: "Singapur davlat avtonom universitetlari va xususiy institutlari o’rtasidagi huquqiy va moliyaviy farqlar (2024–2026 yillar holatiga ko’ra)."
  },
  h("CPE reyestrida muassasani tekshirish usuli"),
  p("Singapurdagi har qanday xususiy institutning faoliyatini tekshirish uchun uchinchi shaxslarga murojaat qilish shart emas. Hukumatning SkillsFuture Singapore qoshidagi rasmiy portali (tpgateway.gov.sg yoki cpe.gov.sg) barcha litsenziyalangan muassasalarning to’liq ro’yxatini ochiq yuritadi. Ushbu portal orqali institutning EduTrust muddati qachon tugashi, u qaysi xorijiy universitetlar bilan hamkorlik qilishi va o’tgan yili talabalar qoniqishi qanday bo’lganini ko’rish mumkin."),
  p("Agar kollej ro’yxatda bo’lmasa yoki uning EduTrust muddati tugagan bo’lsa, u muassasaga hujjat topshirish qat’iyan tavsiya etilmaydi. Shuningdek, beriladigan darajaning O’zbekistonda tan olinishi (nostrifikatsiya) masalasi ham to’g’ridan-to’g’ri bosh kampusning xalqaro reytingdagi o’rniga bog’liq bo’ladi. O’zbekiston Respublikasi Vazirlar Mahkamasining 2019-yildagi 620-son qaroriga ko’ra, faqat dunyoning top-1000 taligiga kirgan xorijiy universitetlar diplomlari to’g’ridan-to’g’ri tan olinadi."),
  p("Agar siz o’qiyotgan xususiy kollej Buyuk Britaniyaning reytingda 800-o’rinda turuvchi kichik universiteti nomidan diplom bersa, u holda O’zbekistonga qaytgach ushbu diplom avtomatik tan olinishi mumkin. Ammo agar hamkor universitet top-1000 ro’yxatida umuman bo’lmasa, davlat xizmatida ishlash uchun Bilim va malakalarni baholash agentligida maxsus nostrifikatsiya imtihonini topshirishga to’g’ri keladi."),
  {
    kind: "stats",
    items: [
      { value: "6 ta", label: "Singapurdagi jami avtonom davlat universitetlari soni", note: "MOE Singapore 2024–2026" },
      { value: "Top 15", label: "NUS va NTU universitetlarining jahon reytingidagi o’rni", note: "QS World University Rankings 2025/2026" },
      { value: "0 soat", label: "Xususiy PEI talabalariga ruxsat etilgan haftalik ish vaqti", note: "MOM qonunchiligi bo’yicha" },
      { value: "4 yil", label: "EduTrust sertifikatining maksimal amal qilish muddati", note: "SkillsFuture CPE mezonlari" }
    ]
  },
  h("O’quv to’lovini himoya qilish sxemasi (FPS)"),
  p("Singapur qonunchiligi xususiy sektor talabalarining pullarini himoya qilish uchun Fee Protection Scheme (FPS) tizimini majburiy qilib qo’ygan. Har bir EduTrust sertifikatiga ega muassasa talabadan qabul qilingan kontrakt to’lovlarini hukumat tomonidan tasdiqlangan sug’urta kompaniyasiga (masalan, Lonpac Insurance yoki Liberty Insurance) yoki maxsus eskrour hisobiga o’tkazishi shart. Bu narsa agar kollej to’satdan bankrot bo’lsa yoki faoliyatini to’xtatsa, talabaning qolgan o’qish puli to’liq qaytarib berilishini kafolatlaydi."),
  p("Biroq bu sug’urta faqat to’langan pulni qaytaradi — u sarflangan vaqt, aviachiptalar, Singapurdagi ijara xarajatlari va yo’qotilgan akademik yilni qoplab bermaydi. Shuning uchun kollej tanlashda moliyaviy ko’rsatkichlar va ta’lim sifatiga alohida mas’uliyat bilan yondashish zarur."),
  {
    kind: "callout",
    title: "Agentlik hiylasiga tushmang",
    text: "Agar sizga biror o’quv markazi 'Singapurga IELTS siz qabul qilamiz va oyiga 2000 dollar topasiz' deb va’da bersa, bilingki, bu xususiy kollejga noqonuniy yo’l bilan yuborish sxemasidir. Singapurda noqonuniy ishlagan xorijiy talaba darhol hibsga olinadi, mamlakatdan chiqarib yuboriladi va umrbod kirish taqiqi qo’yiladi."
  },
  {
    kind: "task",
    title: "Kollej yoki universitetni davlat reyestridan shaxsan tekshiring",
    minutes: 10,
    steps: [
      "Brauzeringizda SkillsFuture Singapore rasmiy sahifasini (tpgateway.gov.sg/resources/information-for-private-education-institutions-(peis)/edutrust-certified-peis) oching.",
      "Qidiruv maydoniga sizga taklif qilingan muassasa nomini (masalan, PSB Academy, Kaplan, MDIS) yozing.",
      "Muassasa profiliga kiring va uning EduTrust sertifikatlash muddati (EduTrust 4-Year yoki EduTrust Provisional) haqiqatan faol ekanini tekshiring.",
      "Universitet beradigan diplom o’z nomidanmi yoki hamkor xorijiy universitet nomidan ekanini daftaringizga qayd eting."
    ],
    result: "Tanlangan muassasaning qonuniy litsenziya maqomi va beriladigan diplomning asl egasi aniqlangan tahliliy yozuv."
  },
  h("Xulosa va qabul strategiyasi"),
  p("Agar sizning maqsadingiz yuqori darajadagi jahon ta’limi, kuchli laboratoriyalar, davlat subsidiyalari va xalqaro tan olinish bo’lsa, maqsadingizni faqat oltita avtonom davlat universitetiga qarating. Agar baholaringiz yoki IELTS darajangiz avtonom universitetlar talabiga yetmasa, ikkinchi yo’l — Singapurdagi davlat politexniklari yoki Buyuk Britaniya va Avstraliyaning kuchli reytingli hamkorlariga ega nufuzli EduTrust 4-Year kollejlaridir. Qaysi yo’lni tanlashingizdan qat’i nazar, agentlikning og’zaki gapiga emas, davlat reyestridagi yozuvga ishoning."),
  {
    kind: "checklist",
    items: [
      "Universitet 6 ta avtonom davlat oliygohi ro’yxatida borligini tekshirish",
      "Xususiy kollej bo’lsa, uning EduTrust 4-Year maqomini tasdiqlash",
      "Beriladigan diplom qaysi xorijiy universitetga tegishli ekanini aniqlash",
      "Hamkor xorijiy universitetning QS top-1000 ro’yxatidagi o’rnini tekshirish",
      "O’qish davomida ishlash qonunan taqiqlanganini inobatga olib byudjet tuzish"
    ]
  }
];

sources["autonomous-vs-private-universities"] = [
  {
    authors: "Ministry of Education (MOE) Singapore",
    year: 2025,
    title: "Autonomous Universities in Singapore: Structure and Governance",
    venue: "",
    role: "avtonom davlat universitetlari maqomi va qonuniy asoslari",
    url: "https://www.moe.gov.sg/post-secondary/overview/autonomous-universities"
  },
  {
    authors: "SkillsFuture Singapore (SSG) / Committee for Private Education (CPE)",
    year: 2025,
    title: "EduTrust Certification Scheme and Register of Private Education Institutions",
    venue: "",
    role: "xususiy ta'lim institutlari va EduTrust reyestri",
    url: "https://www.tpgateway.gov.sg"
  },
  {
    authors: "Ministry of Manpower (MOM) Singapore",
    year: 2026,
    title: "Employment of Foreign Manpower Act: Regulations for Foreign Students",
    venue: "",
    role: "talabalarning ishlash huquqi va taqiqlari",
    url: "https://www.mom.gov.sg"
  },
  {
    authors: "Government of the Republic of Uzbekistan",
    year: 2019,
    title: "Vazirlar Mahkamasining 620-son qarori: Xorijiy diplomlarni tan olish nizomi",
    venue: "",
    role: "xorijiy ta'lim hujjatlarini nostrifikatsiya qilish qoidalari",
    url: "https://lex.uz/docs/4443912"
  }
];

console.log("Lesson 1 compiled successfully.");
