"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PracticeTabs from "./PracticeTabs";

const FULLSCREEN_ROUTES = ["/practice/questions/practice", "/practice/exam"];

export default function PracticeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isFullscreen = FULLSCREEN_ROUTES.some((p) => pathname.startsWith(p));

  if (isFullscreen) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="mx-auto max-w-[1200px] flex-1 w-full px-8 pt-6 pb-24 max-md:px-4 max-md:pt-6 max-md:pb-28">
        <PracticeTabs />
        {children}
      </main>

      <Footer />
    </div>
  );
}
