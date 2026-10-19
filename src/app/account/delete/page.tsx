import Link from "next/link";
import { CaretLeft, EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

import { SITE_URL } from "@/lib/seo";
export const metadata = {
  title: "Delete your Imora account",
  description:
    "How to delete your Imora account and the data held with it — from inside the app, or by email. What is erased, what is kept, and how long it takes.",
  alternates: { canonical: `${SITE_URL}/account/delete` },
};

/**
 * The public account-deletion page.
 *
 * Google Play requires a URL, reachable **without signing in**, that explains
 * how to delete an account and what happens to the data — and it is checked by
 * a reviewer who does not have an account. That constraint shapes the whole
 * page: nothing here is behind auth, and the email route is given equal
 * standing to the in-app button, because someone who has lost access to their
 * login is exactly the person most likely to be reading it.
 *
 * It is deliberately specific about what survives. "We delete everything" is
 * the easy sentence and it is not true — completed payments are kept as
 * accounting records, and backups age out on their own rotation rather than
 * being rewritten on request. Saying so here is what makes the rest credible,
 * and it matches `/api/account/delete`, which is the code that actually runs.
 */

const ERASED = [
  "Your profile — name, email, exam date, goals, and study settings.",
  "Every practice session, test and drill result, and the band estimates built from them.",
  "Your course progress, vocabulary progress and saved words.",
  "Your study plan and planner board.",
  "Leaderboard entries, daily activity and streak history.",
  "Any feedback you sent us, and the Telegram link if you connected one.",
  "Your sign-in credential itself, so the account can no longer be used.",
];

const KEPT = [
  {
    what: "Payment records",
    why: "Completed transactions are accounting records we are required to keep for tax purposes. They are not linked to a usable account once it is deleted, and they are never used for anything else.",
  },
  {
    what: "Encrypted backups",
    why: "Backups are not edited in place. Copies of deleted data age out on the normal rotation rather than being rewritten on request.",
  },
];

export default function DeleteAccountPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-[760px] flex-1 px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary transition-colors"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Imora
        </Link>

        <header className="mt-8 border-b border-border pb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
            Imora Account
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight max-md:text-3xl">
            Delete your account
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            You can delete your Imora account and the data held with it at any time. There is no
            form to fill in and nothing to justify — deletion is permanent and cannot be undone.
          </p>
        </header>

        <section className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">From inside the app</h2>
          <p className="mt-3 leading-relaxed text-muted">
            The fastest route, and the one that acts immediately.
          </p>
          <ol className="mt-4 space-y-2.5 text-muted">
            <li className="flex gap-3">
              <span className="font-bold text-primary">1.</span>
              <span>Open Imora on your phone and go to the <strong>Profile</strong> tab.</span>
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-primary">2.</span>
              <span>Tap <strong>Account</strong>.</span>
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-primary">3.</span>
              <span>
                Tap <strong>Delete account</strong> and confirm. Your data is erased straight away.
              </span>
            </li>
          </ol>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">By email</h2>
          <p className="mt-3 leading-relaxed text-muted">
            If you cannot sign in — a lost password, a Telegram account you no longer have access
            to — email us from the address on the account, or from the address you signed up with,
            with the subject <strong>&ldquo;Delete my account&rdquo;</strong>. We verify the request
            and erase the account within <strong>30 days</strong>, usually much sooner.
          </p>
          <a
            href="mailto:support@imora.uz?subject=Delete%20my%20account"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:border-primary hover:text-primary transition-colors"
          >
            <EnvelopeSimple size={16} weight="bold" />
            support@imora.uz
          </a>
        </section>

        <section className="mt-12 border-t border-border pt-8">
          <h2 className="text-xl font-bold tracking-tight">What is erased</h2>
          <ul className="mt-4 space-y-2.5 text-muted">
            {ERASED.map((line) => (
              <li
                key={line}
                className="flex gap-2.5 before:content-['—'] before:shrink-0 before:text-primary/60"
              >
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold tracking-tight">What is kept, and why</h2>
          <div className="mt-4 space-y-5">
            {KEPT.map((row) => (
              <div key={row.what}>
                <p className="font-semibold">{row.what}</p>
                <p className="mt-1 leading-relaxed text-muted">{row.why}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-xl border border-border bg-card p-6">
          <h2 className="text-base font-bold tracking-tight">Downloads stay on your device</h2>
          <p className="mt-2 leading-relaxed text-muted">
            Lessons you have read, XP earned offline, and your on-device word list are stored on the
            phone itself and were never tied to the account. Deleting your account does not remove
            them. To clear those too, delete the app.
          </p>
        </section>

        <p className="mt-10 text-sm leading-relaxed text-muted">
          Questions about any of this are covered in more detail in our{" "}
          <Link href="/privacy" className="font-semibold text-primary hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </main>

      <Footer />
    </div>
  );
}
