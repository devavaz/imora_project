"use client";

import { Path } from "@phosphor-icons/react";
import type { CurriculumNode } from "./curriculum-data";

/**
 * Empty lesson board — same chrome as the English-track stage (header, work,
 * footer) so the IELTS path already feels like a player. Bodies land later.
 */
export default function CurriculumStage({ node }: { node: CurriculumNode }) {
  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 items-center gap-3 px-5 py-3.5 max-md:px-4">
        <span className="tag">Curriculum</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
        <div className="my-auto w-full max-w-[34rem] text-center">
          <span className="mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary/10 text-primary">
            <Path size={20} weight="duotone" className="-rotate-45" />
          </span>
          <h1 className="mt-5 text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
            {node.title}
          </h1>
          <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
            {node.rule}
          </p>
          <p className="mx-auto mt-6 max-w-[42ch] text-sm leading-relaxed text-muted">
            This lesson is being written. The path stays on the IELTS menu so
            you can see the whole exam while we fill it in.
          </p>
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-center border-t border-border/50 px-5 py-4 max-md:px-4">
        <button
          type="button"
          disabled
          className="rounded-lg bg-surface px-16 py-3 text-sm font-bold text-muted ring-1 ring-black/[0.06]"
        >
          Coming soon
        </button>
      </footer>
    </section>
  );
}
