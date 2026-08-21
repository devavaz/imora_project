import { LegalPage, LegalSection } from "@/components/LegalPage";

export const metadata = {
  title: "Refund Policy",
  description: "When and how you can request a refund for a Imora Pro subscription.",
  alternates: { canonical: "https://imora.uz/refund-policy" },
};

const LI = "flex gap-2 before:content-['—'] before:text-muted/50";

export default function RefundPolicyPage() {
  return (
    <LegalPage title="Refund Policy" updated="23 July 2026">
      <LegalSection title="Try before you buy">
        <p>
          Imora has a free tier so you can explore the platform — mock tests, drills, and features —
          before purchasing a Pro plan. We encourage you to use it to decide whether Imora is right for
          you.
        </p>
      </LegalSection>

      <LegalSection title="Eligibility for a refund">
        <p>You may request a full refund if:</p>
        <ul className="space-y-1.5">
          <li className={LI}>you request it within 7 days of your purchase, and</li>
          <li className={LI}>you have not substantially used the Pro content during that period.</li>
        </ul>
        <p>
          We may decline requests where there are signs of abuse — for example, downloading large
          amounts of content and then asking for a refund.
        </p>
      </LegalSection>

      <LegalSection title="Non-refundable cases">
        <ul className="space-y-1.5">
          <li className={LI}>requests made more than 7 days after purchase;</li>
          <li className={LI}>renewals you were reminded about before the charge;</li>
          <li className={LI}>partial refunds for unused time on a plan already in use.</li>
        </ul>
      </LegalSection>

      <LegalSection title="How to request a refund">
        <p>
          Email{" "}
          <a href="mailto:support@imora.uz" className="text-primary hover:underline">support@imora.uz</a>{" "}
          from the address on your account, with your order details and the reason for the request.
          We aim to reply within 3 business days.
        </p>
        <p>
          Approved refunds are issued through LemonSqueezy to your original payment method. Depending
          on your bank, it may take several business days for the funds to appear.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
