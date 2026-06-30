"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import AuthModal from "./AuthModal";

export default function LandingNavbar() {
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");

  const openSignIn = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };

  const openSignUp = () => {
    setAuthView("signup");
    setAuthOpen(true);
  };

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] w-full max-w-[1184px] items-center justify-between px-8 max-md:h-[60px] max-md:px-4">
          {/* Logo */}
          <Link
            href="/"
            className="flex shrink-0 items-center transition-opacity hover:opacity-90"
          >
            <Image
              src="/imora.png"
              alt="Get9"
              width={56}
              height={56}
              className="h-14 w-14 -mr-3 object-contain max-md:h-11 max-md:w-11 max-md:-mr-2.5"
              quality={100}
              priority
            />
            <span className="text-[26px] font-black tracking-tight text-foreground max-md:text-[22px]">
              Get9
            </span>
          </Link>

          {/* Right — auth actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openSignIn}
              className="rounded-full px-4 py-2 text-sm font-bold text-foreground/80 transition-colors hover:text-foreground max-md:px-3 max-md:text-[13px]"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={openSignUp}
              className="flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm font-bold text-white transition-all hover:bg-foreground/90 max-md:px-3 max-md:text-[13px]"
            >
              Get started
            </button>
          </div>
        </div>
      </header>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        initialView={authView}
      />
    </>
  );
}
