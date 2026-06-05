"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, Target } from "@phosphor-icons/react";

const practiceTabs = [
  { label: "Question Bank", href: "/practice/questions", icon: BookOpenText },
  { label: "Full-Length Tests", href: "/practice/tests", icon: Target },
];

export default function PracticeTabs() {
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-10 border-b border-border/60 mb-10 overflow-x-auto no-scrollbar min-[901px]:hidden max-md:gap-0 max-md:border-0 max-md:mb-5 max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden">
      {practiceTabs.map((tab) => {
        const isActive = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-2.5 relative pb-4 transition-colors max-md:gap-1.5 max-md:rounded-full max-md:border max-md:px-3 max-md:py-2 max-md:pb-2 max-md:mr-2 max-md:shrink-0 ${
              isActive
                ? "text-[#2ECC71] max-md:border-primary/30 max-md:bg-primary/8"
                : "text-muted hover:text-foreground max-md:border-border/50 max-md:bg-surface/50"
            }`}
          >
            <tab.icon size={22} weight="regular" className="max-md:size-[16px]" />
            <span className="text-[17px] font-bold whitespace-nowrap tracking-wide max-md:text-xs max-md:font-semibold max-md:tracking-normal">{tab.label}</span>
            {isActive && (
              <div className="absolute bottom-0 left-0 w-full h-[3px] bg-[#2ECC71] rounded-t-full max-md:hidden" />
            )}
          </Link>
        );
      })}
    </div>
  );
}
