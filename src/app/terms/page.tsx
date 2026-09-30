import Link from "next/link";
import { LegalPage, LegalSection, legalLi } from "@/components/LegalPage";

export const metadata = {
  title: "Terms of Service",
  description:
    "The terms that govern your use of the Imora IELTS preparation platform on the web and in the iOS and Android apps.",
  alternates: { canonical: "https://imora.uz/terms" },
};

const TOC = [
  { id: "acceptance", title: "Agreement" },
  { id: "accounts", title: "Your account" },
  { id: "subscriptions", title: "Plans & payments" },
  { id: "refunds", title: "Refunds" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "your-content", title: "Your content" },
  { id: "our-content", title: "Our content & licence" },
  { id: "ai-feedback", title: "AI feedback" },
  { id: "ielts", title: "Not affiliated with IELTS" },
  { id: "app-stores", title: "App Store & Google Play" },
  { id: "termination", title: "Termination" },
  { id: "liability", title: "Disclaimers & liability" },
  { id: "law", title: "Governing law" },
  { id: "changes", title: "Changes & contact" },
];

export default function TermsPage() {
  return (
    <LegalPage
      doc="terms"
      title="Terms of Service"
      updated="30 September 2026"
      readMinutes={7}
      lede="The rules for using Imora on the web and in our iOS and Android apps: what you get, what you agree to, and what we each promise. Written to be read, not just scrolled past."
      toc={TOC}
    >
      <LegalSection
        id="acceptance"
        index={1}
        title="Agreement to these Terms"
        summary="Using Imora on any platform means you accept these Terms. If you don't agree, don't use the service."
      >
        <p>
          These Terms of Service (&ldquo;Terms&rdquo;) govern your access to and use of Imora, an
          IELTS preparation platform operated by Imora Education (&ldquo;Imora&rdquo;,
          &ldquo;we&rdquo;, &ldquo;us&rdquo;), available at imora.uz and through the Imora mobile
          applications on the Apple App Store and Google Play. By creating an account or using the
          platform on any device, you agree to these Terms and to our{" "}
          <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>. If
          you do not agree, do not use Imora.
        </p>
      </LegalSection>

      <LegalSection
        id="accounts"
        index={2}
        title="Your account"
        summary="Be at least 13, give accurate details, and keep your sign-in to yourself."
      >
        <p>
          You may sign in with Google, Telegram, or an email address. You must be at least 13 years
        old — or the minimum age of digital consent in your country, if higher — to use Imora. You
          are responsible for keeping your credentials secure and for all activity under your
          account; one account is for one person.
        </p>
        <p>
          Provide accurate information, and tell us at <strong>support@imora.uz</strong> right away
          if you believe your account has been accessed without your permission. You can delete
          your account at any time as described in the{" "}
          <Link href="/privacy#retention-deletion" className="text-primary hover:underline">
            Privacy Policy
          </Link>.
        </p>
      </LegalSection>

      <LegalSection
        id="subscriptions"
        index={3}
        title="Plans and payments"
        summary="A free tier plus fixed-length Pro plans (1, 3, 6 and 12 months). Plans do not auto-renew unless the checkout says so, and prices you already paid never change."
      >
        <p>
          Imora offers a free tier and paid Pro plans of fixed lengths (1, 3, 6, and 12 months). What
          each plan includes and its current price are shown on the{" "}
          <Link href="/pricing" className="text-primary hover:underline">pricing page</Link> at the
          time of purchase. Prices and features may change over time; changes never affect a period
          you have already paid for.
        </p>
        <ul className="space-y-2">
          <li className={legalLi}>
            <span>
              <strong>No silent renewals.</strong> Pro access lasts for the period you purchased and
              does not auto-renew unless the checkout explicitly states otherwise. If a renewing
              plan is ever offered, its renewal price and cancellation method will be shown before
              you pay, and you will be able to cancel at any time before renewal.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>Payment processing.</strong> Card payments are handled by LemonSqueezy; local
              transfers via UzCard/Humo are activated manually after we confirm the payment. We
              never store your card details.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              <strong>In-app purchases.</strong> If you buy Pro inside the iOS or Android app, the
              purchase is billed by Apple or Google under their payment terms, and managed —
              including cancellation — through your App Store or Google Play account settings.
            </span>
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="refunds"
        index={4}
        title="Refunds"
        summary="Direct purchases: full refund within 7 days if you haven't substantially used Pro. Store purchases: refunds go through Apple or Google."
      >
        <p>
          Refunds for purchases made directly from us are handled under our{" "}
          <Link href="/refund-policy" className="text-primary hover:underline">Refund Policy</Link>{" "}
          — in short, a full refund within 7 days of purchase if you have not substantially used the
          Pro content. Purchases billed by Apple or Google must be refunded through those platforms
          under their own refund policies; we cannot issue refunds for payments we did not process.
        </p>
      </LegalSection>

      <LegalSection
        id="acceptable-use"
        index={5}
        title="Acceptable use"
        summary="Study with it, don't strip-mine it: no account sharing, bulk copying, or breaking the paywall."
      >
        <p>When using Imora, you agree not to:</p>
        <ul className="space-y-2">
          <li className={legalLi}>share, resell, or redistribute paid content or your account access;</li>
          <li className={legalLi}>scrape, copy, or download exam content, audio, or transcripts in bulk, whether manually or with automated tools;</li>
          <li className={legalLi}>attempt to bypass access controls, rate limits, or payment gating;</li>
          <li className={legalLi}>upload or submit unlawful, harmful, hateful, sexually explicit, or infringing material through any feature;</li>
          <li className={legalLi}>impersonate others or misrepresent your affiliation with anyone;</li>
          <li className={legalLi}>interfere with the platform&rsquo;s security or normal operation, or probe it for vulnerabilities without permission;</li>
          <li className={legalLi}>manipulate XP, streaks, or leaderboards through automated or fraudulent activity.</li>
        </ul>
        <p>We may suspend or terminate accounts that violate these rules.</p>
      </LegalSection>

      <LegalSection
        id="your-content"
        index={6}
        title="Your content"
        summary="What you write and record stays yours. You give us permission to process it so we can grade it and track your progress, and we can remove content that breaks the rules."
      >
        <p>
          Anything you submit — writing responses, speaking recordings, planner notes — remains
          yours. You grant us a limited, worldwide, non-exclusive licence to store and process it
          solely to operate the platform: generating your feedback, computing your scores, and
          showing you your own history. This licence ends when you delete the content or your
          account, except for copies we must keep for legal reasons.
        </p>
        <p>
          Where your content is visible to others (for example, a display name on a leaderboard),
          you are responsible for it. We may remove content and restrict accounts that post
          objectionable or abusive material, and you can report such material to{" "}
          <strong>support@imora.uz</strong> — we review reports and act on confirmed violations
          within 24 hours.
        </p>
      </LegalSection>

      <LegalSection
        id="our-content"
        index={7}
        title="Our content and your licence to use Imora"
        summary="We give you a personal, non-transferable licence to use Imora for your own study. The platform and its original content belong to us."
      >
        <p>
          We grant you a limited, personal, non-exclusive, non-transferable, revocable licence to
          use Imora and its content for your own, non-commercial IELTS study. The platform, its
          original drills, lessons, generated audio, and software are owned by Imora Education and
          protected by intellectual-property law. Practice materials that reference published test
          books remain the property of their respective rights holders and are used for educational
          practice.
        </p>
        <p>
          You may not copy, modify, distribute, publicly display, reverse-engineer, or create
          derivative works from the platform or its content except as these Terms or the law
          expressly allow.
        </p>
      </LegalSection>

      <LegalSection
        id="ai-feedback"
        index={8}
        title="AI-generated feedback"
        summary="AI band scores are practice estimates, not official results. Useful for studying — never a guarantee."
      >
        <p>
          Writing and Speaking evaluations, estimated band scores, and study recommendations are
          generated automatically by AI models. They are provided for guidance only: they are
          estimates, not official IELTS results, and may contain errors or miss things a human
          examiner would catch. Do not rely on them as a prediction or guarantee of your performance
          on the real exam.
        </p>
      </LegalSection>

      <LegalSection
        id="ielts"
        index={9}
        title="Not affiliated with IELTS"
        summary="Imora is an independent study tool. We have no connection to the official IELTS bodies."
      >
        <p>
          Imora is an independent study platform. We are not affiliated with, endorsed by, or
          sponsored by Cambridge University Press &amp; Assessment, the British Council, IDP: IELTS
          Australia, or any official IELTS body. &ldquo;IELTS&rdquo; and related names are
          trademarks of their respective owners and are used here only to describe the exam we help
          you prepare for.
        </p>
      </LegalSection>

      <LegalSection
        id="app-stores"
        index={10}
        title="App Store and Google Play terms"
        summary="These Terms are between you and Imora — not Apple or Google. The stores only distribute the app."
      >
        <p>
          If you use Imora through an app downloaded from the Apple App Store or Google Play, the
          following also applies:
        </p>
        <ul className="space-y-2">
          <li className={legalLi}>
            <span>
              These Terms are concluded between you and Imora Education only — not with Apple Inc.
              or Google LLC. Apple and Google are not responsible for the app or its content, and
              have no obligation to provide maintenance or support for it.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              Your use of the app must also comply with the store&rsquo;s own terms, including
              Apple&rsquo;s App Store Terms of Service and the Google Play Terms of Service, and the
              usage rules for the store you downloaded it from.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              To the extent the app fails to conform to an applicable warranty, you may notify the
              store and it may refund the purchase price of the app; to the maximum extent permitted
              by law, the store has no other warranty obligation for the app.
            </span>
          </li>
          <li className={legalLi}>
            <span>
              Apple and its subsidiaries are third-party beneficiaries of these Terms with respect
              to the iOS app, and may enforce them against you as such. You represent that you are
              not located in a country subject to a U.S. government embargo and are not on any U.S.
              government list of prohibited or restricted parties.
            </span>
          </li>
        </ul>
      </LegalSection>

      <LegalSection
        id="termination"
        index={11}
        title="Termination"
        summary="You can leave any time by deleting your account. We can suspend accounts that break these Terms."
      >
        <p>
          You may stop using Imora and delete your account at any time. We may suspend or terminate
          your access if you materially breach these Terms, if the law requires it, or if we
          discontinue the service — in which case we will give reasonable notice where we can. On
          termination, your licence to use the platform ends; sections that by their nature should
          survive (ownership, disclaimers, liability limits) survive.
        </p>
      </LegalSection>

      <LegalSection
        id="liability"
        index={12}
        title="Disclaimers and limitation of liability"
        summary="Imora is provided as-is. We can't guarantee a band score, and our liability is capped at what you paid us in the last 12 months."
      >
        <p>
          Imora is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties
          of any kind, express or implied. We do not guarantee uninterrupted availability, that the
          content is error-free, or any particular band score or exam outcome.
        </p>
        <p>
          To the maximum extent permitted by law, Imora Education is not liable for indirect,
          incidental, or consequential losses arising from your use of the platform, and our total
          liability for any claim is limited to the amount you paid us in the 12 months before the
          claim arose. Nothing in these Terms excludes liability that cannot be excluded under the
          law that applies to you.
        </p>
      </LegalSection>

      <LegalSection
        id="law"
        index={13}
        title="Governing law"
        summary="Uzbek law governs these Terms, without taking away protections your local law guarantees you."
      >
        <p>
          These Terms are governed by the laws of the Republic of Uzbekistan. If you are a consumer
          in another country, you keep any protection granted by the mandatory laws of the country
          where you live. Before bringing a formal claim, please contact us — most issues can be
          resolved directly with support.
        </p>
      </LegalSection>

      <LegalSection
        id="changes"
        index={14}
        title="Changes and contact"
        summary="If these Terms materially change, we tell you before the change takes effect."
      >
        <p>
          We may update these Terms from time to time. The date at the top reflects the latest
          version; for material changes we will notify you in the app or by email before they take
          effect. Continued use after a change means you accept the updated Terms.
        </p>
        <p>
          Imora Education, Republic of Uzbekistan. Questions? Contact us at{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
