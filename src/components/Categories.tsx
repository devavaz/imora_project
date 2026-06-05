"use client";

import Link from "next/link";
import {
  MathOperations,
  BookOpen,
  PencilLine,
  Target,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

const categories: { icon: Icon; label: string; count: string; href: string }[] = [
  { icon: MathOperations, label: "Math", count: "320+ questions", href: "/practice/questions?topic=Math" },
  { icon: BookOpen, label: "Reading", count: "280+ questions", href: "/practice/questions?topic=English+Reading" },
  { icon: PencilLine, label: "Writing", count: "250+ questions", href: "/practice/questions?topic=Writing" },
  { icon: Target, label: "Full-Length Tests", count: "Timed mocks", href: "/practice/tests" },
];

export default function Categories() {
  return (
    <section className="border-t border-border bg-white/60 backdrop-blur-sm px-8 max-md:px-5">
      <div className="animate-reveal-up-4 mx-auto flex max-w-[1120px] items-center justify-center gap-3 overflow-x-auto py-5 max-md:justify-start max-md:gap-2.5 max-md:py-4 max-sm:gap-2">
        {categories.map((cat) => (
          <Link
            key={cat.label}
            href={cat.href}
            className="group flex items-center gap-2.5 whitespace-nowrap rounded-full border border-border bg-white px-5 py-2.5 transition-all hover:border-primary/30 hover:bg-primary/5 hover:shadow-[0_2px_12px_rgba(46,204,113,0.1)] max-sm:px-3.5 max-sm:py-2"
          >
            <cat.icon size={20} weight="duotone" className="text-primary transition-transform group-hover:scale-110" />
            <div className="flex flex-col">
              <span className="text-[13px] font-semibold text-foreground max-sm:text-[12px]">
                {cat.label}
              </span>
              <span className="text-[10px] text-muted max-sm:hidden">{cat.count}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
