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
              alt="Imora"
              width={56}
              height={56}
              className="h-12 w-12 -mr-1.5 object-contain max-md:h-10 max-md:w-10"
              quality={100}
              priority
            />
            <span className="text-[24px] font-black tracking-tight text-foreground max-md:text-[20px]">
              Imora
            </span>
            <span className="ml-1.5 inline-flex items-center rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm max-md:text-[9px] max-md:px-1">
              Beta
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
