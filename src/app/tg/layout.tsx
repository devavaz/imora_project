"use client";

import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TelegramProvider } from "@/context/TelegramContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import QueryProvider from "@/components/QueryProvider";
import { useTelegramAuth } from "@/hooks/useTelegramAuth";
import { House, BookOpen, Trophy, UserCircle } from "@phosphor-icons/react";

function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, error, retry } = useTelegramAuth();
  const { loading, sessionSyncing } = useAuth();

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-coral/10">
            <UserCircle size={28} weight="duotone" className="text-coral" />
          </div>
          <p className="text-sm font-bold text-foreground">Auth Error</p>
          <p className="mt-1 text-xs text-muted">{error || "Could not authenticate with Telegram."}</p>
          <button
            onClick={retry}
            className="mt-4 rounded-full bg-primary px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-hover active:scale-[0.98]"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (status !== "authenticated" || loading || sessionSyncing) {
    return <LoadingSkeleton />;
  }

  return <>{children}</>;
}

function LoadingSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex-1 p-5">
        <div className="mb-6 h-8 w-48 animate-pulse rounded-lg bg-surface" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
        <div className="mt-5 h-28 animate-pulse rounded-2xl bg-surface" />
        <div className="mt-4 h-44 animate-pulse rounded-2xl bg-surface" />
      </div>
    </div>
  );
}

const tabs = [
  { href: "/tg", label: "Home", icon: House },
  { href: "/tg/courses", label: "Courses", icon: BookOpen },
  { href: "/tg/leaderboard", label: "Ranks", icon: Trophy },
  { href: "/tg/profile", label: "Profile", icon: UserCircle },
];

function BottomTabs() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-14 items-center justify-around">
        {tabs.map((tab) => {
          const isActive = tab.href === "/tg"
            ? pathname === "/tg"
            : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center gap-0.5 px-4 py-1 transition-colors ${
                isActive ? "text-primary" : "text-muted"
              }`}
            >
              <tab.icon size={22} weight={isActive ? "fill" : "duotone"} />
              <span className="text-[10px] font-semibold">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default function TelegramLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <TelegramProvider>
        <QueryProvider>
          <AuthProvider>
            <AuthGate>
              <div className="min-h-screen bg-background pb-20">
                {children}
              </div>
              <BottomTabs />
            </AuthGate>
          </AuthProvider>
        </QueryProvider>
      </TelegramProvider>
    </>
  );
}
