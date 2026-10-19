import Link from "next/link";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { CaretLeft, Chalkboard, Buildings, PaperPlaneTilt } from "@phosphor-icons/react/dist/ssr";
import { Callout, KeyTerm, Steps, Step } from "@/components/lesson/blocks";
import { TEACHER_TIERS, BUSINESS_TIERS, LOWEST_PLAN_AMOUNT, formatCurrency } from "./config";
import {
  telegramChatUrl,
  teacherPartnerTelegramMessage,
  businessInquiryTelegramMessage,
  TELEGRAM_SUPPORT_HANDLE,
} from "@/lib/telegram";

import { SITE_URL } from "@/lib/seo";
export const metadata = {
  title: "Partners",
  description:
    "Teach with Imora and earn recurring commission on every student, or bring Imora to your academy with volume seat rates and a co-branded portal.",
  alternates: { canonical: `${SITE_URL}/partners` },
};

/**
 * "Simple MDX" layout, same as /profile/about — one text column at the
 * lesson-body reading scale, `Callout`/`KeyTerm`/`Steps` for texture instead
 * of bespoke chrome. This replaces what used to be a client-side calculator
 * (a payout dial, a tier-selector, a details-form modal) with a static page:
 * two comparison tables and a Telegram link per audience. The dial computed
 * the same commission arithmetic a human reads off the table in five seconds,
 * and the modal collected fields a Telegram chat asks for anyway — neither
 * survives the trip from "impressive to build" to "a teacher on a bus with
 * bad signal can use this in one tap."
 */
export default function PartnersPage() {
  const teacherCta = telegramChatUrl(undefined, teacherPartnerTelegramMessage({ tierName: "Not sure yet" }));
  const businessCta = telegramChatUrl(undefined, businessInquiryTelegramMessage({ tierName: "Not sure yet" }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" narrow>
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-primary"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Pricing
        </Link>

        <article className="mt-4">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">Partners</p>
          <h1 className="mt-2 text-4xl font-black leading-[1.1] tracking-tight max-md:text-3xl">
            Teach with Imora,
            <br />
            or bring it to your academy.
          </h1>
          <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-foreground/90">
            There are two ways to partner with Imora: as a teacher, sending your own students
            here and earning a recurring cut of what they pay — or as an academy, running
            IELTS prep for a whole cohort on one shared dashboard.
          </p>

          {/* ── Teachers ─────────────────────────────────────────────────── */}
          <h2 className="mt-10 mb-3 flex items-center gap-2 text-lg font-bold text-foreground">
            <Chalkboard size={18} weight="duotone" className="text-primary" />
            For teachers
          </h2>
          <p className="mb-4 max-w-[62ch] text-[15px] leading-relaxed text-foreground/80">
            <KeyTerm>Free, forever.</KeyTerm> Your students join at a discount, the AI marks
            their writing and speaking, and you keep a recurring share of what they pay —
            every month they stay subscribed. No card, no setup fee, nothing to lose if it
            doesn&apos;t work out.
          </p>

          <div className="my-5 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[28rem] border-collapse text-left text-sm leading-snug">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Level</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Active students</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">You earn</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Students save</th>
                </tr>
              </thead>
              <tbody>
                {TEACHER_TIERS.map((t) => (
                  <tr key={t.id} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2.5 align-top font-semibold text-foreground">
                      {t.name}
                      {t.highlight && (
                        <span className="ml-1.5 text-[10px] font-black uppercase tracking-wide text-primary">
                          Most popular
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">{t.activeStudents}</td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">{t.commissionPct}% recurring</td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">{t.studentDiscountPct}% off Pro</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mb-6 max-w-[62ch] text-[13px] leading-relaxed text-muted-foreground">
            You never have to pick a level — it&apos;s set by how many active students you
            bring, and it only goes up from there. Commission is paid on the discounted price
            (Pro from {formatCurrency(LOWEST_PLAN_AMOUNT)} so&apos;m), on your card or
            Humo, on the 1st of every month.
          </p>
          <a
            href={teacherCta}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[15px] font-bold text-primary hover:underline"
          >
            <PaperPlaneTilt size={16} weight="fill" />
            Message us on Telegram for your teacher pass
          </a>

          {/* ── Academies ────────────────────────────────────────────────── */}
          <h2 className="mt-12 mb-3 flex items-center gap-2 text-lg font-bold text-foreground">
            <Buildings size={18} weight="duotone" className="text-primary" />
            For academies
          </h2>
          <p className="mb-4 max-w-[62ch] text-[15px] leading-relaxed text-foreground/80">
            One contract covers every branch. Take <KeyTerm>wholesale seats</KeyTerm> if IELTS
            prep is bundled into your tuition, or <KeyTerm>revenue share</KeyTerm> if students
            pay Imora directly — either way, your teachers stop marking mocks by hand and get
            a dashboard for every class instead.
          </p>

          <div className="my-5 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[28rem] border-collapse text-left text-sm leading-snug">
              <thead className="bg-secondary/50">
                <tr>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Contract</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Seats</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Revenue share</th>
                  <th className="px-3 py-2.5 align-top font-bold text-foreground">Students save</th>
                </tr>
              </thead>
              <tbody>
                {BUSINESS_TIERS.map((t) => (
                  <tr key={t.id} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2.5 align-top font-semibold text-foreground">
                      {t.name}
                      {t.highlight && (
                        <span className="ml-1.5 text-[10px] font-black uppercase tracking-wide text-primary">
                          Most popular
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">{t.seatRange}</td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">
                      {t.commissionPct}%
                      {t.perSeat != null && ` · or ${formatCurrency(t.perSeat)} so'm/seat`}
                    </td>
                    <td className="px-3 py-2.5 align-top text-foreground/80">{t.studentDiscountPct}% off Pro</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mb-6 max-w-[62ch] text-[13px] leading-relaxed text-muted-foreground">
            Learning Center and Premier Academy get a co-branded student portal; Enterprise &amp;
            Agency adds a custom domain and white-label options. Corporate transfer, official
            invoice or UzCard — with documentation for your accounting either way.
          </p>
          <a
            href={businessCta}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[15px] font-bold text-primary hover:underline"
          >
            <PaperPlaneTilt size={16} weight="fill" />
            Message us on Telegram to talk contract
          </a>

          {/* ── How it works ─────────────────────────────────────────────── */}
          <h2 className="mt-12 mb-3 text-lg font-bold text-foreground">How it works</h2>
          <Steps>
            <Step>
              <p>
                <KeyTerm>Message us on Telegram.</KeyTerm> Tell us whether you&apos;re a teacher
                or an academy, and roughly how many students.
              </p>
            </Step>
            <Step>
              <p>
                <KeyTerm>We set you up.</KeyTerm> A promo code and dashboard for a teacher, or a
                contract and portal for an academy — usually within a day.
              </p>
            </Step>
            <Step>
              <p>
                <KeyTerm>Get paid every month.</KeyTerm> Commission lands on your card or
                invoice for as long as your students stay active. Nothing already paid is
                clawed back if one cancels.
              </p>
            </Step>
          </Steps>

          {/* ── FAQ ──────────────────────────────────────────────────────── */}
          <h2 className="mt-10 mb-3 text-lg font-bold text-foreground">Questions</h2>

          <h3 className="mb-1 text-base font-bold text-foreground">Is it really free for teachers?</h3>
          <p className="mb-4 max-w-[60ch] text-[15px] leading-relaxed text-foreground/80">
            Yes. The dashboard, student tracking and your referral code are free forever —
            teachers never pay Imora anything.
          </p>

          <h3 className="mb-1 text-base font-bold text-foreground">How is commission calculated?</h3>
          <p className="mb-4 max-w-[60ch] text-[15px] leading-relaxed text-foreground/80">
            On what each student actually pays, after their discount, every month they stay
            subscribed — not a one-time signup bonus.
          </p>

          <h3 className="mb-1 text-base font-bold text-foreground">Can academies pay by invoice?</h3>
          <p className="mb-4 max-w-[60ch] text-[15px] leading-relaxed text-foreground/80">
            Yes — corporate transfer, official invoice or UzCard, with full documentation for
            your accounting.
          </p>

          <Callout type="note" title="What if a student stops paying?">
            <p>
              Commission simply pauses for that student and resumes if they resubscribe.
              Nothing already paid to you is clawed back.
            </p>
          </Callout>
        </article>

        <p className="mt-12 border-t border-border/50 pt-5 text-xs text-muted/60">
          Questions we didn&apos;t cover? Message {TELEGRAM_SUPPORT_HANDLE} on Telegram anytime.
        </p>
      </PageShell>
    </div>
  );
}
