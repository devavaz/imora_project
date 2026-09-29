import type { ReactNode } from "react";
import { ProPaywall } from "@/components/ProPaywall";

interface ProPreviewLockProps {
  /**
   * What a free reader sees behind the paywall. Pass a *cut-down* preview, not
   * the full page: the gate runs on the server, and anything rendered here
   * reaches the browser however blurred it looks.
   */
  children: ReactNode;
  title: string;
  description: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

/**
 * Preview + paywall for a whole Pro-only surface. The preview is inert — no
 * focus, no clicks, hidden from screen readers — so the only thing on the page
 * a reader can act on is the paywall. Decide access on the server
 * (`canUseProFeature`) and render this only when it says no.
 */
export function ProPreviewLock({
  children,
  title,
  description,
  secondaryHref,
  secondaryLabel,
}: ProPreviewLockProps) {
  return (
    <div className="relative">
      <div
        inert
        aria-hidden
        className="pointer-events-none max-h-[calc(100dvh-4rem)] select-none overflow-hidden blur-[3px] [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
      >
        {children}
      </div>
      <div className="absolute inset-x-0 top-0 flex justify-center px-4">
        <ProPaywall
          title={title}
          description={description}
          secondaryHref={secondaryHref}
          secondaryLabel={secondaryLabel}
          className="w-full"
        />
      </div>
    </div>
  );
}
