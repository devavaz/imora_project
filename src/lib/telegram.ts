// The single Telegram bot for the whole app. It serves two purposes:
//   • Authentication — mints 6-digit login codes (see /api/bot/telegram).
//   • Feedback — a direct contact channel from the feedback widget.
// Keep the username/URL here so the auth flow and the feedback widget never
// drift apart.
export const TELEGRAM_BOT_USERNAME = "imorauzbot";
export const TELEGRAM_BOT_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}`;
/** Opens the bot and auto-sends `/start login` so the webhook mints a code. */
export const TELEGRAM_LOGIN_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}?start=login`;

// Human support chat (billing receipts, account help). Not the bot.
export const TELEGRAM_SUPPORT_USERNAME = "imorasupport";
export const TELEGRAM_SUPPORT_HANDLE = `@${TELEGRAM_SUPPORT_USERNAME}`;
export const TELEGRAM_SUPPORT_URL = `https://t.me/${TELEGRAM_SUPPORT_USERNAME}`;

/**
 * Open a Telegram chat with optional pre-filled text (like mailto:?body=).
 * Works on Telegram mobile apps and most Telegram Desktop/Web builds:
 *   https://t.me/<user>?text=<urlencoded message>
 */
export function telegramChatUrl(
  username: string = TELEGRAM_SUPPORT_USERNAME,
  text?: string,
): string {
  const user = username.replace(/^@/, "");
  const base = `https://t.me/${user}`;
  if (!text?.trim()) return base;
  return `${base}?text=${encodeURIComponent(text.trim())}`;
}

/** Prefill for teacher referral-partner sign-ups. */
export function teacherPartnerTelegramMessage(opts: {
  tierName: string;
  /** Cohort size label, e.g. "Up to 10 active students" or "12". */
  activeStudents?: string;
  /** Teacher's display name. */
  name?: string;
  /** Telegram @handle or phone. */
  contact?: string;
  /** City / region. */
  city?: string;
}): string {
  const lines = [
    `Assalomu alaykum! Imora teacher partner bo'lmoqchiman.`,
    ``,
    `Daraja: ${opts.tierName}`,
  ];
  if (opts.activeStudents?.trim()) {
    lines.push(`O'quvchilar soni: ${opts.activeStudents.trim()}`);
  }
  if (opts.name?.trim()) {
    lines.push(`Ism: ${opts.name.trim()}`);
  }
  if (opts.contact?.trim()) {
    lines.push(`Aloqa: ${opts.contact.trim()}`);
  }
  if (opts.city?.trim()) {
    lines.push(`Shahar: ${opts.city.trim()}`);
  }
  lines.push(
    ``,
    `Men o'qituvchiman va o'quvchilarimni Imora ga ulamoqchiman.`,
    ``,
    `Referral kod va dashboard olish bo'yicha yordam bering.`,
  );
  return lines.join("\n");
}

/** Prefill for 1-on-1 admission strategy consultation requests. */
export function admissionStrategyTelegramMessage(opts?: {
  /** Human-readable chosen day, e.g. "Wednesday, Aug 6" or "Not sure yet". */
  dateLabel?: string;
  /** Chosen time of day, e.g. "Morning". */
  timeLabel?: string;
}): string {
  const lines = [
    `Assalomu alaykum! 1-on-1 Admission Strategy konsultatsiyasi haqida ma'lumot olmoqchiman.`,
    ``,
    `Maqsad universitet(lar) va joriy IELTS bandim bo'yicha maslahat kerak.`,
  ];
  if (opts?.dateLabel?.trim()) {
    const time = opts.timeLabel?.trim() ? ` (${opts.timeLabel.trim()})` : "";
    lines.push(``, `Menga qulay vaqt: ${opts.dateLabel.trim()}${time}`);
  }
  return lines.join("\n");
}

/** Prefill for academy / business partnership inquiries. */
export function businessInquiryTelegramMessage(opts: {
  tierName: string;
  seats?: string;
}): string {
  const seatsLine = opts.seats ? `Talabalar soni: ${opts.seats}\n` : "";
  return (
    `Assalomu alaykum! Imora Business bo'yicha bog'lanmoqchiman.\n\n` +
    `Tarif: ${opts.tierName}\n` +
    seatsLine +
    `Tashkilot (o'quv markazi / akademiya): \n\n` +
    `Imora ni o'quvchilarim uchun ulash bo'yicha taklif oling.`
  );
}

/** Prefill for Pro payment receipt messages after UzCard transfer. */
export function proPaymentTelegramMessage(opts: {
  planTitle: string;
  amount: string;
  /** Firebase / Google email when known (Telegram-only accounts may not have one). */
  email?: string | null;
  /** Teacher referral code when student paid with a partner discount. */
  promoCode?: string | null;
  /** Site-wide sale note, e.g. "Lock in sale −25%" — explains a lower transfer. */
  discountNote?: string | null;
}): string {
  const emailLine =
    opts.email && opts.email.includes("@")
      ? `Email: ${opts.email.trim()}\n`
      : "";
  const promoLine = opts.promoCode?.trim()
    ? `Promo: ${opts.promoCode.trim().toUpperCase()}\n`
    : "";
  const discountLine = opts.discountNote?.trim()
    ? `Chegirma: ${opts.discountNote.trim()}\n`
    : "";
  return (
    `Assalomu alaykum! Imora Pro to'lov qildim.\n\n` +
    `Plan: ${opts.planTitle}\n` +
    `Summa: ${opts.amount}\n` +
    promoLine +
    discountLine +
    emailLine +
    `\nChekni (screenshot) shu yerga yuboraman — Pro aktivatsiya uchun.`
  );
}
