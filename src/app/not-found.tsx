import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MagnifyingGlass, BookOpen, Exam, Headphones } from "@phosphor-icons/react/dist/ssr";
import Navbar from "@/components/LazyNavbar";
import OpenToGuests from "@/components/OpenToGuests";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The page you're looking for doesn't exist. Go back to Imora and keep practising IELTS.",
  robots: { index: false, follow: false },
};

const QUICK_LINKS = [
  { href: "/drills",    label: "Drills",     icon: MagnifyingGlass, desc: "Targeted question-type practice" },
  { href: "/tests",     label: "Mock Tests",  icon: Exam,            desc: "Full Cambridge practice papers" },
  { href: "/courses",   label: "Lessons",     icon: BookOpen,        desc: "Structured IELTS courses" },
  { href: "/podcast",   label: "Podcast",     icon: Headphones,      desc: "BBC 6 Minute English" },
];

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-6 py-16 relative">
      <Navbar />
      {/* No route matched, so no pathname rule could have marked this public. */}
      <OpenToGuests />
      <div className="max-w-lg w-full text-center space-y-6">
        {/* Big 404 */}
        <div className="space-y-2">
          <p className="text-[96px] font-black leading-none tracking-tight text-foreground/10 select-none">
            404
          </p>
          <h1 className="text-2xl font-bold text-foreground">Page not found</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            This page doesn&apos;t exist or has moved. Pick up where you left off.
          </p>
        </div>

        {/* Quick links */}
        <div className="grid grid-cols-2 gap-3 text-left">
          {QUICK_LINKS.map(({ href, label, icon: Icon, desc }) => (
            <Link
              key={href}
              href={href}
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 hover:border-primary/30 hover:shadow-sm transition-all"
            >
              <Icon size={18} weight="duotone" className="mt-0.5 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground leading-snug">{desc}</p>
              </div>
            </Link>
          ))}
        </div>

        {/* Back home */}
        <Link
          href="/home"
          className="btn-ghost inline-flex items-center gap-2 px-5 text-sm font-bold"
        >
          <ArrowLeft size={14} weight="bold" />
          Back to Imora
        </Link>
      </div>
    </div>
  );
}
