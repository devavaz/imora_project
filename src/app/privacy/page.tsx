import { LegalPage, LegalSection, legalLi } from "@/components/LegalPage";

export const metadata = {
  title: "Privacy Policy",
  description:
    "What data Imora collects on the web and mobile apps, how it is used and shared, how long it is kept, and how to delete your account and data.",
  alternates: { canonical: "https://imora.uz/privacy" },
};

const TOC = [
  { id: "overview", title: "Who we are" },
  { id: "data-we-collect", title: "Information we collect" },
  { id: "how-we-use", title: "How we use it" },
  { id: "ai-processing", title: "AI processing" },
  { id: "sharing", title: "Who we share it with" },
  { id: "cookies", title: "Cookies & analytics" },
  { id: "retention-deletion", title: "Retention & account deletion" },
  { id: "security", title: "Security" },
  { id: "your-rights", title: "Your rights" },
  { id: "mobile-apps", title: "Mobile apps & permissions" },
  { id: "children", title: "Children" },
  { id: "changes", title: "Changes & contact" },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      doc="privacy"
      title="Privacy Policy"
      updated="24 August 2026"
      readMinutes={6}
      lede="We collect the minimum we need to run an IELTS preparation platform: your account, your practice history, and the responses you ask us to grade. We do not sell your data, and you can delete everything at any time."
      toc={TOC}
    >
      <LegalSection
        id="overview"
        index={1}
        title="Who we are"
        summary="Imora Education operates imora.uz and the Imora apps for iOS and Android. This policy covers all of them."
      >
        <p>
          This Privacy Policy explains what personal data Imora Education (&ldquo;Imora&rdquo;,
          &ldquo;we&rdquo;, &ldquo;us&rdquo;) collects when you use the Imora website at imora.uz or
          the Imora mobile applications distributed through the Apple App Store and Google Play, why
          we collect it, who we share it with, and the choices you have. It applies to every Imora
          product unless a feature tells you otherwise at the point of use.
        </p>
        <p>
          If anything here is unclear, contact us at <strong>support@imora.uz</strong> before using
          the platform — by creating an account you confirm you have read this policy.
        </p>
      </LegalSection>

      <LegalSection
        id="data-we-collect"
        index={2}
        title="Information we collect"
        summary="Account details, your practice history, the writing and speaking you submit for feedback, your subscription status, and basic usage data. Nothing more."
      >
        <ul className="space-y-2">
          <li className={legalLi}>
            <span>
              <strong>Account details</strong> — your name, email address, and, if you sign in with
              Google or Telegram, the identifier and basic profile (name, photo) those services
              share with us. We never see your passwords for those services.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Practice data</strong> — your answers, scores, band estimates, streaks, XP,
              completed lessons, vocabulary progress, and study-planner entries.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Submissions</strong> — writing responses you type and speaking responses you
              record when you explicitly ask for AI feedback. Audio is only captured while you are
              recording; the microphone is never accessed in the background.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Payment records</strong> — which plan you bought, when, and its status. Card
              numbers are handled entirely by our payment processors and are never stored on
              Imora&rsquo;s servers.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Usage &amp; device data</strong> — pages and screens visited, feature usage,
              approximate region, and general device, OS, and browser information, used for
              analytics and to keep the service secure.
            </span>
          </li>
        </ul>
        <p>
          We do not collect precise location, contacts, photos, health data, or any data from other
          apps on your device.
        </p>
      </LegalSection>

      <LegalSection
        id="how-we-use"
        index={3}
        title="How we use your data"
        summary="To run Imora, grade your practice, process payments, send reminders you opted into, and keep the service secure. We never sell your personal data."
      >
        <ul className="space-y-2">
          <li className={legalLi}>to provide the platform, save your progress, and personalise practice;</li>
          <li className={legalLi}>to generate AI feedback and estimated band scores on your submissions;</li>
          <li className={legalLi}>to process purchases and manage your Pro access;</li>
          <li className={legalLi}>to send study reminders through Telegram or push notifications, only if you enable them;</li>
          <li className={legalLi}>to answer support requests;</li>
          <li className={legalLi}>to understand aggregate usage, improve the platform, and prevent abuse and fraud.</li>
        </ul>
        <p>
          We rely on the following legal bases: performance of our contract with you (running the
          platform), your consent (reminders, microphone recording), and our legitimate interests
          (security, analytics, improving the service). <strong>We do not sell or rent your
          personal data</strong>, and we do not use it for third-party advertising.
        </p>
      </LegalSection>

      <LegalSection
        id="ai-processing"
        index={4}
        title="AI processing of your submissions"
        summary="Writing and speaking you submit for feedback is sent to an AI provider to be graded. It is used to grade your work — not to advertise to you."
      >
        <p>
          When you request feedback on a writing or speaking response, we send that submission to a
          third-party AI provider (currently Google&rsquo;s Gemini API) to generate the evaluation.
          The submission is transmitted securely and used to produce your feedback. AI-generated
          scores are estimates for study purposes only — see the{" "}
          <a href="/terms#ai-feedback" className="text-primary hover:underline">Terms of Service</a>{" "}
          for the full disclaimer.
        </p>
      </LegalSection>

      <LegalSection
        id="sharing"
        index={5}
        title="Service providers we share data with"
        summary="A small set of infrastructure providers process data on our behalf — hosting, sign-in, payments, media delivery, analytics. Each gets only what its job requires."
      >
        <p>
          We use trusted third parties to operate Imora. They process data only as needed to provide
          their service to us and are bound by their own privacy commitments:
        </p>
        <ul className="space-y-2">
          <li className={legalLi}>
            <span><strong>Google Firebase</strong> — authentication and sign-in.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Neon</strong> — managed database hosting for profiles and practice history.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Vercel</strong> — application hosting.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Cloudflare</strong> — audio and image delivery, and network security.</span>
          </li>
          <li className={legalLi}>
            <span><strong>LemonSqueezy</strong> — card payment processing and billing records.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Google (Gemini API)</strong> — AI grading of submissions you send for feedback.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Telegram</strong> — optional sign-in and optional study reminders.</span>
          </li>
          <li className={legalLi}>
            <span><strong>Google Analytics</strong> — aggregate usage statistics.</span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>PostHog</strong> — product analytics: which features are used and where
              sign-up and checkout are abandoned. Essay text, transcripts and email addresses are
              stripped before anything is sent.
            </span>
          </li>
        </ul>
        <p>
          Some of these providers operate outside your country. Where data crosses borders, it is
          protected in transit and handled under the provider&rsquo;s standard data-protection
          safeguards. Beyond service providers, we disclose personal data only if the law requires
          it or to protect the rights and safety of our users.
        </p>
      </LegalSection>

      <LegalSection
        id="cookies"
        index={6}
        title="Cookies and analytics"
        summary="One essential cookie keeps you signed in; analytics tells us which features are used. You can block cookies in your browser."
      >
        <p>
          We use an essential, secure session cookie to keep you signed in, and analytics cookies to
          understand how the platform is used. You can control or delete cookies through your
          browser settings; disabling the essential cookie will prevent sign-in from working. We do
          not use advertising cookies and we do not track you across other companies&rsquo; websites
          or apps.
        </p>
      </LegalSection>

      <LegalSection
        id="retention-deletion"
        index={7}
        title="Data retention and account deletion"
        summary="We keep your data while your account is active. Ask us to delete your account and we erase your personal data within 30 days."
      >
        <p>
          We keep your data for as long as your account is active, so your progress is there when
          you come back. You can delete your account and all associated personal data at any time,
          two ways:
        </p>
        <ul className="space-y-2">
          <li className={legalLi}>
            <span>
              in the mobile app, under <strong>Profile → Account → Delete account</strong>. This
              acts immediately: your profile, practice history, results, course and vocabulary
              progress, study plan, leaderboard entries and sign-in credential are erased as you
              confirm it.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              by emailing <strong>support@imora.uz</strong> from the address on your account with
              the subject &ldquo;Delete my account&rdquo; — the route to use if you can no longer
              sign in. We verify the request and erase the account within <strong>30 days</strong>.
            </span>
          </li>
        </ul>
        <p>
          Full details of what is erased and what is kept are on our{" "}
          <a href="/account/delete" className="font-semibold text-primary hover:underline">
            account deletion page
          </a>
          . Limited records are retained longer only where the law requires it — completed payments
          are kept as accounting records for tax purposes, and are not linked to a usable account
          once it is deleted. Residual copies in encrypted backups are purged on the backup rotation
          cycle rather than being rewritten on request. Deletion is available to all users,
          including those who signed up through the mobile apps or with Telegram.
        </p>
      </LegalSection>

      <LegalSection
        id="security"
        index={8}
        title="Security"
        summary="Data is encrypted in transit, access is restricted, and payments never touch our servers."
      >
        <p>
          All traffic between your device and Imora is encrypted with TLS. Session tokens are stored
          in secure, HttpOnly cookies; access to production data is limited to those who need it to
          operate the service. No system is perfectly secure — if we ever discover a breach
          affecting your personal data, we will notify you without undue delay.
        </p>
      </LegalSection>

      <LegalSection
        id="your-rights"
        index={9}
        title="Your rights"
        summary="Access, correct, export, or delete your data — or withdraw consent — by emailing us. No fee, no hoops."
      >
        <p>Wherever you live, we extend the same rights to you. You can:</p>
        <ul className="space-y-2">
          <li className={legalLi}>access the personal data we hold about you and request a copy in a portable format;</li>
          <li className={legalLi}>correct inaccurate data;</li>
          <li className={legalLi}>delete your account and data (see section 7);</li>
          <li className={legalLi}>withdraw consent for optional processing, such as reminders, at any time;</li>
          <li className={legalLi}>object to or restrict processing based on legitimate interests;</li>
          <li className={legalLi}>complain to your local data-protection authority.</li>
        </ul>
        <p>
          To exercise any of these, email <strong>support@imora.uz</strong> from the address on your
          account. We respond within 30 days and never charge for a first request.
        </p>
      </LegalSection>

      <LegalSection
        id="mobile-apps"
        index={10}
        title="Mobile apps and device permissions"
        summary="The apps ask permission before using the microphone or sending notifications, and both are optional. We do not track you across other apps."
      >
        <p>
          The Imora apps for iOS and Android collect the same data described above, and request
          device permissions only when a feature needs them:
        </p>
        <ul className="space-y-2">
          <li className={legalLi}>
            <span>
              <strong>Microphone</strong> — requested only when you start a speaking exercise, used
              only while you record, and always revocable in your device settings.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Notifications</strong> — study reminders are strictly opt-in and can be turned
              off in the app or in your device settings at any time.
            </span>
          </li>
        </ul>
        <p>
          We do not use the iOS advertising identifier (IDFA) or Android advertising ID, and we do
          not track you across apps or websites owned by other companies. The data-collection
          disclosures on our App Store product page and Google Play Data Safety section reflect this
          policy. Declining any optional permission never blocks the rest of the app.
        </p>
      </LegalSection>

      <LegalSection
        id="children"
        index={11}
        title="Children"
        summary="Imora is for users 13 and over. If a younger child has signed up, tell us and we will delete the account."
      >
        <p>
          Imora is not directed at children under 13 (or the higher minimum age of digital consent
          in your country), and we do not knowingly collect their personal data. If you believe a
          child has created an account, contact us at <strong>support@imora.uz</strong> and we will
          delete it promptly.
        </p>
      </LegalSection>

      <LegalSection
        id="changes"
        index={12}
        title="Changes and contact"
        summary="If this policy changes in a way that matters, we tell you before it takes effect."
      >
        <p>
          We may update this policy as the platform evolves. The date at the top always reflects the
          latest version, and for material changes we will notify you in the app or by email before
          they take effect. Continued use after a change means the updated policy applies.
        </p>
        <p>
          Data controller: <strong>Imora Education</strong>, Republic of Uzbekistan. For any privacy
          question or request, contact{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
