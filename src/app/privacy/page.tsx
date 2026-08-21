import { LegalPage, LegalSection } from "@/components/LegalPage";

export const metadata = {
  title: "Privacy Policy",
  description: "How Imora collects, uses, and protects your personal data.",
  alternates: { canonical: "https://imora.uz/privacy" },
};

const LI = "flex gap-2 before:content-['—'] before:text-muted/50";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="23 July 2026">
      <LegalSection title="Overview">
        <p>
          This Privacy Policy explains what data Imora Education (&ldquo;Imora&rdquo;, &ldquo;we&rdquo;)
          collects when you use imora.uz, why we collect it, and the choices you have. We keep data
          collection to what we need to run the platform and help you prepare for IELTS.
        </p>
      </LegalSection>

      <LegalSection title="Data we collect">
        <ul className="space-y-1.5">
          <li className={LI}>
            <span><strong className="font-semibold text-foreground">Account details</strong> — your name, email address, and (if used) your Google or Telegram profile identifier.</span>
          </li>
          <li className={LI}>
            <span><strong className="font-semibold text-foreground">Practice data</strong> — your answers, scores, streaks, XP, study planner, and progress statistics.</span>
          </li>
          <li className={LI}>
            <span><strong className="font-semibold text-foreground">Submissions</strong> — writing and speaking responses you send for AI feedback.</span>
          </li>
          <li className={LI}>
            <span><strong className="font-semibold text-foreground">Payment records</strong> — your plan and subscription status. Card details are handled by LemonSqueezy, not stored by us.</span>
          </li>
          <li className={LI}>
            <span><strong className="font-semibold text-foreground">Usage &amp; device data</strong> — basic analytics such as pages visited and general device/browser information.</span>
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How we use your data">
        <ul className="space-y-1.5">
          <li className={LI}>to provide the platform, save your progress, and personalise practice;</li>
          <li className={LI}>to generate AI feedback and estimated band scores;</li>
          <li className={LI}>to process subscriptions and manage Pro access;</li>
          <li className={LI}>to send study reminders through Telegram if you enable them;</li>
          <li className={LI}>to improve the platform and keep it secure.</li>
        </ul>
        <p>We do not sell your personal data.</p>
      </LegalSection>

      <LegalSection title="Service providers we share with">
        <p>We use trusted third parties to operate Imora. They only process data as needed to provide their service:</p>
        <ul className="space-y-1.5">
          <li className={LI}><span><strong className="font-semibold text-foreground">Google Firebase</strong> — authentication and database.</span></li>
          <li className={LI}><span><strong className="font-semibold text-foreground">LemonSqueezy</strong> — payment processing.</span></li>
          <li className={LI}><span><strong className="font-semibold text-foreground">Cloudflare R2</strong> — audio and image delivery.</span></li>
          <li className={LI}><span><strong className="font-semibold text-foreground">Telegram</strong> — optional login and study reminders.</span></li>
          <li className={LI}><span><strong className="font-semibold text-foreground">Google Analytics</strong> — anonymous usage statistics.</span></li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          We use essential cookies to keep you signed in (a secure session cookie) and analytics
          cookies to understand how the platform is used. You can control cookies through your browser
          settings, though disabling essential cookies may break sign-in.
        </p>
      </LegalSection>

      <LegalSection title="Data retention">
        <p>
          We keep your data for as long as your account is active. If you delete your account, we
          remove your personal data within a reasonable period, except where we must retain limited
          records (for example, payment records) to meet legal obligations.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          You can access, correct, or delete your personal data, and request a copy of it. To make a
          request, email{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>{" "}
          from the address on your account. We will respond within a reasonable time.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          Imora is not intended for children under 13, and we do not knowingly collect their data. If
          you believe a child has provided us data, contact us and we will remove it.
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          We may update this policy; material changes are reflected in the &ldquo;last updated&rdquo;
          date above. For any privacy question, contact{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
