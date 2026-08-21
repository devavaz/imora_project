import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/LegalPage";

export const metadata = {
  title: "Terms of Service",
  description: "The terms that govern your use of the Imora IELTS preparation platform.",
  alternates: { canonical: "https://imora.uz/terms" },
};

const LI = "flex gap-2 before:content-['—'] before:text-muted/50";

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="23 July 2026">
      <LegalSection title="1. Acceptance of terms">
        <p>
          These Terms of Service (&ldquo;Terms&rdquo;) govern your access to and use of Imora, an
          IELTS preparation platform operated by Imora Education (&ldquo;Imora&rdquo;, &ldquo;we&rdquo;,
          &ldquo;us&rdquo;), available at imora.uz. By creating an account or using the platform, you
          agree to these Terms. If you do not agree, please do not use Imora.
        </p>
      </LegalSection>

      <LegalSection title="2. Your account">
        <p>
          You may sign in with Google, Telegram, or an email address. You are responsible for keeping
          your account secure and for all activity that happens under it. You must be at least 13
          years old (or the minimum age of digital consent in your country) to use Imora.
        </p>
        <p>
          Please provide accurate information and let us know at{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>{" "}
          if you believe your account has been used without your permission.
        </p>
      </LegalSection>

      <LegalSection title="3. Subscriptions and payments">
        <p>
          Imora offers a free tier and paid Pro plans (1, 3, and 6 months). Payments are processed by
          our third-party provider, LemonSqueezy — we do not store your card details. Prices and
          plan features are shown on the pricing page and may change over time; changes do not affect
          a subscription you have already paid for.
        </p>
        <p>
          Pro access lasts for the period you purchased and does not auto-renew unless stated at
          checkout. Refunds are handled under our{" "}
          <Link href="/refund-policy" className="text-primary hover:underline">Refund Policy</Link>.
        </p>
      </LegalSection>

      <LegalSection title="4. Acceptable use">
        <p>When using Imora, you agree not to:</p>
        <ul className="space-y-1.5">
          <li className={LI}>share, resell, or redistribute paid content or your account access;</li>
          <li className={LI}>scrape, copy, or download exam content, audio, or transcripts in bulk;</li>
          <li className={LI}>attempt to bypass access controls, rate limits, or payment gating;</li>
          <li className={LI}>upload unlawful, harmful, or infringing material through any feature;</li>
          <li className={LI}>interfere with the platform&rsquo;s security or normal operation.</li>
        </ul>
        <p>We may suspend or terminate accounts that violate these Terms.</p>
      </LegalSection>

      <LegalSection title="5. Content and intellectual property">
        <p>
          The Imora platform, its original drills, lessons, and AI feedback are owned by Imora Education
          and are provided for your personal, non-commercial study only. Practice materials that
          reference published test books remain the property of their respective rights holders and
          are used for educational practice.
        </p>
        <p>
          Anything you submit — such as writing or speaking responses — remains yours. You grant us a
          limited licence to process it in order to provide feedback and track your progress.
        </p>
      </LegalSection>

      <LegalSection title="6. AI-generated feedback">
        <p>
          Writing and Speaking evaluations, estimated band scores, and study recommendations are
          generated automatically and are provided for guidance only. They are estimates, not
          official IELTS results, and may contain errors. Do not rely on them as a guarantee of your
          performance on the real exam.
        </p>
      </LegalSection>

      <LegalSection title="7. Not affiliated with IELTS">
        <p>
          Imora is an independent study platform. We are not affiliated with, endorsed by, or
          sponsored by Cambridge University Press &amp; Assessment, the British Council, IDP:
          IELTS Australia, or any official IELTS body. &ldquo;IELTS&rdquo; and related names are
          trademarks of their respective owners and are used here only to describe the exam we help
          you prepare for.
        </p>
      </LegalSection>

      <LegalSection title="8. Disclaimers and liability">
        <p>
          Imora is provided &ldquo;as is&rdquo; without warranties of any kind. We do not guarantee
          any particular band score or exam outcome. To the extent permitted by law, Imora Education is
          not liable for indirect or consequential losses arising from your use of the platform.
        </p>
      </LegalSection>

      <LegalSection title="9. Changes and contact">
        <p>
          We may update these Terms from time to time. Material changes will be reflected by the
          &ldquo;last updated&rdquo; date above. Continued use after changes means you accept the
          updated Terms.
        </p>
        <p>
          Questions? Contact us at{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
