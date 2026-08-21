"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import TelegramCodeEntry from "@/components/TelegramCodeEntry";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { needsEmailVerification } from "@/lib/email-verification";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  // Already signed in and verified — bounce to the app.
  useEffect(() => {
    if (!loading && user && !needsEmailVerification(user)) {
      router.replace("/home");
    }
  }, [loading, user, router]);

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background px-6 min-[901px]:-ml-[180px] min-[901px]:w-screen">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2AABEE]/10">
            <PaperPlaneTilt size={26} weight="fill" className="text-[#2AABEE]" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-foreground">Sign in to Imora</h1>
          <p className="mt-1 text-sm text-muted">Continue with a one-time Telegram code</p>
        </div>

        <TelegramCodeEntry onSuccess={() => router.replace("/home")} />
      </div>
    </main>
  );
}
