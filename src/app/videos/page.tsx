import type { Metadata } from "next";
import { Video } from "lucide-react";

import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Study Videos — Coming Soon | Get9",
  description:
    "Curated IELTS video lessons with timestamped notes — coming soon on Get9.",
  alternates: { canonical: "https://get9.uz/videos" },
};

export default function VideosPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-6 pb-28 md:pb-6">
        <div className="max-w-md w-full text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-white text-muted shadow-3xs">
            <Video className="h-6 w-6" strokeWidth={1.75} />
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Coming soon
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Study Videos
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              Curated IELTS lessons with timestamped notes — watch tips, save
              ideas, then practice on Get9. We&apos;re building it now.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
