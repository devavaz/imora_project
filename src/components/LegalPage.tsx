import type { ReactNode } from "react";
import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  /** Human-readable last-updated date, e.g. "23 July 2026". */
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-[720px] flex-1 px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5">
        <Link
          href="/profile/about"
          className="mb-8 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary transition-colors"
        >
          <CaretLeft size={16} weight="bold" />
          About Imora
        </Link>

        <h1 className="text-3xl font-black tracking-tight max-md:text-2xl">{title}</h1>
        <p className="mt-2 text-sm text-muted/70">Last updated: {updated}</p>

        <div className="mt-8">{children}</div>
      </main>

      <Footer />
    </div>
  );
}

/** A titled section within a legal page. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="text-lg font-black tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}
