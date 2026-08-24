import { LegalPage, LegalSection, legalLi } from "@/components/LegalPage";

export const metadata = {
  title: "Refund Policy",
  description: "When and how you can request a refund for an Imora Pro subscription.",
  alternates: { canonical: "https://imora.uz/refund-policy" },
};

const TOC = [
  { id: "try-first", title: "Try before you buy" },
  { id: "eligibility", title: "Eligibility" },
  { id: "non-refundable", title: "Non-refundable cases" },
  { id: "how-to", title: "How to request one" },
  { id: "store-purchases", title: "App Store & Google Play" },
];

export default function RefundPolicyPage() {
  return (
    <LegalPage
      doc="refund"
      title="Refund Policy"
      updated="24 August 2026"
      readMinutes={2}
      lede="A full refund within 7 days of purchase if you haven't substantially used Pro — and a free tier so you can try Imora properly before paying at all."
      toc={TOC}
    >
      <LegalSection
        id="try-first"
        index={1}
        title="Try before you buy"
        summary="The free tier exists so you can decide whether Pro is worth it before spending anything."
      >
        <p>
          Imora has a free tier so you can explore the platform — mock tests, drills, and features —
          before purchasing a Pro plan. We encourage you to use it to decide whether Imora is right
          for you.
        </p>
      </LegalSection>

      <LegalSection
        id="eligibility"
        index={2}
        title="Eligibility for a refund"
        summary="Within 7 days of purchase, if you haven't substantially used the Pro content."
      >
        <p>You may request a full refund if:</p>
        <ul className="space-y-2">
          <li className={legalLi}>you request it within 7 days of your purchase, and</li>
          <li className={legalLi}>you have not substantially used the Pro content during that period.</li>
        </ul>
        <p>
          We may decline requests where there are signs of abuse — for example, downloading large
          amounts of content and then asking for a refund.
        </p>
      </LegalSection>

      <LegalSection
        id="non-refundable"
        index={3}
        title="Non-refundable cases"
      >
        <ul className="space-y-2">
          <li className={legalLi}>requests made more than 7 days after purchase;</li>
          <li className={legalLi}>renewals you were reminded about before the charge;</li>
          <li className={legalLi}>partial refunds for unused time on a plan already in use.</li>
        </ul>
      </LegalSection>

      <LegalSection
        id="how-to"
        index={4}
        title="How to request a refund"
        summary="One email with your order details. We reply within 3 business days."
      >
        <p>
          Email <strong>support@imora.uz</strong> from the address on your account, with your order
          details and the reason for the request. We aim to reply within 3 business days.
        </p>
        <p>
          Approved refunds are issued to your original payment method — through LemonSqueezy for
          card payments, or by transfer for UzCard/Humo payments. Depending on your bank, it may
          take several business days for the funds to appear.
        </p>
      </LegalSection>

      <LegalSection
        id="store-purchases"
        index={5}
        title="Purchases made through the App Store or Google Play"
        summary="If Apple or Google billed you, the refund goes through them — we can't reverse a charge we didn't process."
      >
        <p>
          If you bought Pro inside the iOS or Android app, the payment was processed by Apple or
          Google, and refunds are handled under their policies: request one through{" "}
          <a
            href="https://reportaproblem.apple.com"
            className="text-primary hover:underline"
            rel="noopener noreferrer"
            target="_blank"
          >
            reportaproblem.apple.com
          </a>{" "}
          for the App Store, or through your Google Play order history. We cannot issue refunds for
          payments we did not process, but we&rsquo;re happy to help you with the request.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
