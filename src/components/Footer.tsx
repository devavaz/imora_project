import Link from "next/link";
import Image from "next/image";
import { ArrowSquareOut, TelegramLogo } from "@phosphor-icons/react/dist/ssr";
import { TELEGRAM_SUPPORT_HANDLE, TELEGRAM_SUPPORT_URL } from "@/lib/telegram";

/**
 * The site footer — landing page and the legal pages.
 *
 * ── Why it's this big ──────────────────────────────────────────────────────
 * The landing's last section is the closing CTA on sage `#eef4ef`; a 5px-tall
 * grey strip under it read as an accident rather than an ending. This gives the
 * page a real bottom: the full link map (which was already declared in this
 * file but never rendered), one support route, and the wordmark set large and
 * clipped by the viewport edge so the page finishes on the brand.
 *
 * The oversized wordmark is decoration only — `aria-hidden`, and every word in
 * it is said elsewhere in the footer. It uses the same neutral/green palette as
 * the sections above (see `landing/how-it-works.tsx`); the page deliberately has
 * no black surfaces, so it fades to white rather than sitting on a dark slab.
 */

const PRACTISE = [
  { href: "/tests", label: "Mock tests" },
  { href: "/mini-tests", label: "Mini tests" },
  { href: "/drills", label: "Drills" },
  { href: "/courses", label: "Courses" },
  { href: "/roadmap", label: "Challenge" },
  { href: "/vocabulary", label: "Vocabulary" },
  { href: "/podcast", label: "Podcast Room" },
] as const;

/*
  Its own column rather than two more rows under Practise. These are not
  practice surfaces — they are the half of the platform that is about where the
  practice leads, and burying them under "Practise" is precisely the confusion
  the landing page was rebuilt to fix.

  `/admission/universities` is deliberately absent: it is a Coming Soon shell
  and carries `robots: noindex`, so a footer link on every page of the site
  would be both a dead end for readers and a crawl instruction we contradict.
  Add it here when the database ships.
*/
const PLAN = [
  { href: "/admission", label: "Study destinations" },
  { href: "/job", label: "Career maps" },
  { href: "/majors", label: "Majors map" },
] as const;

const COMPANY = [
  { href: "/pricing", label: "Pricing" },
  { href: "/pricing#faq", label: "FAQ" },
  { href: "/learn", label: "How learning works" },
  { href: "/profile/about", label: "About" },
] as const;

const LEGAL = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refund-policy", label: "Refund Policy" },
] as const;

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly { href: string; label: string }[];
}) {
  return (
    <div>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
        {title}
      </h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              /* The underline grows from the left on hover rather than switching
                 on — same green swipe grammar the landing uses for emphasis. */
              className="group relative inline-block text-[14px] leading-snug text-neutral-500 transition-colors duration-150 hover:text-neutral-950"
            >
              {l.label}
              <span
                aria-hidden
                className="absolute -bottom-0.5 left-0 h-px w-full origin-left scale-x-0 bg-brand-primary transition-transform duration-300 group-hover:scale-x-100"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative w-full overflow-hidden border-t border-neutral-200/80 bg-white">
      <div className="mx-auto w-full max-w-[78rem] px-6 pt-16 sm:px-10 sm:pt-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.6fr)] lg:gap-16">
          {/* Brand block */}
          <div className="max-w-sm">
            <Link href="/" className="flex items-center gap-[3px] transition-opacity hover:opacity-90">
              <Image
                src="/imora.webp"
                alt="Imora"
                width={56}
                height={56}
                className="h-7 w-7 shrink-0"
              />
              <span className="text-[26px] font-black tracking-tight text-neutral-950">Imora</span>
            </Link>

            {/* The blurb runs on every page of the site, so it has to describe
                the platform rather than its first product. Four clauses, one
                per step of the journey the landing page opens with, in the
                same order. */}
            <p className="mt-5 text-[14.5px] leading-[1.6] text-neutral-500">
              IELTS on real Cambridge papers with AI marking, 34 study
              destinations, admission mentoring, and 55 career maps — the whole
              way from a band to the job it was for.
            </p>

            {/* Support. The one thing in the footer people come looking for, so
                it gets a control rather than a link in a list. */}
            <a
              href={TELEGRAM_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-7 inline-flex items-center gap-2.5 rounded-full border border-neutral-200 bg-white py-2 pl-3 pr-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_8px_24px_-14px_rgba(12,23,17,0.4)]"
            >
              <TelegramLogo size={20} weight="fill" className="shrink-0 text-[#2AABEE]" />
              <span className="text-[13.5px] font-medium text-neutral-900">
                Support on Telegram
              </span>
              <span className="text-[13px] text-neutral-400">{TELEGRAM_SUPPORT_HANDLE}</span>
              <ArrowSquareOut size={14} weight="bold" className="h-3.5 w-3.5 shrink-0 text-neutral-300 transition-colors duration-200 group-hover:text-neutral-900" />
            </a>
          </div>

          {/* Link map */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4 lg:justify-items-end">
            <FooterColumn title="Practise" links={PRACTISE} />
            <FooterColumn title="Plan ahead" links={PLAN} />
            <FooterColumn title="Company" links={COMPANY} />
            <FooterColumn title="Legal" links={LEGAL} />
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-neutral-200/80 py-6 text-[13px] text-neutral-400 sm:flex-row sm:items-center">
          <p>© {year} Imora. All rights reserved.</p>
          <p className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-primary" />
            Free to start — no card needed
          </p>
        </div>
      </div>

      {/*
        Oversized wordmark, clipped by the footer's bottom edge. The gradient
        fades it into the white ground so it reads as a watermark and never
        competes with the links above it — and `translate-y` is what puts the
        cut where a descender would be, which is what stops it looking like a
        heading that happens to be huge. Pure decoration: `aria-hidden`, and the
        section's `overflow-hidden` does the clipping.
      */}
      <div aria-hidden className="pointer-events-none select-none px-6 sm:px-10">
        <span className="mx-auto block max-w-[78rem] translate-y-[0.14em] bg-gradient-to-b from-[#c9e6d6] via-[#e4f2ea] to-white bg-clip-text text-center text-[clamp(4.5rem,17.5vw,15rem)] font-black leading-[0.8] tracking-[-0.045em] text-transparent">
          Imora
        </span>
      </div>
    </footer>
  );
}
