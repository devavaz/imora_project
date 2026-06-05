"use client";

import { ArrowRight, Star, SealCheck } from "@phosphor-icons/react";

const testimonials = [
  {
    name: "Aisha R.",
    context: "Tashkent, Uzbekistan",
    before: 5.5,
    after: 7.0,
    quote: "I went from guessing to actually understanding every question.",
    avatar: "AR",
  },
  {
    name: "Marcus T.",
    context: "Manila, Philippines",
    before: 6.0,
    after: 7.5,
    quote: "The adaptive practice felt like having a private tutor 24/7.",
    avatar: "MT",
  },
  {
    name: "Priya S.",
    context: "Mumbai, India",
    before: 5.5,
    after: 7.0,
    quote: "My Writing band jumped a full point in just six weeks.",
    avatar: "PS",
  },
  {
    name: "David K.",
    context: "Lagos, Nigeria",
    before: 6.5,
    after: 8.0,
    quote: "Finally, a prep tool that doesn't feel like homework.",
    avatar: "DK",
  },
  {
    name: "Sofia M.",
    context: "Bogotá, Colombia",
    before: 5.0,
    after: 6.5,
    quote: "I could see my weak spots disappear in real time.",
    avatar: "SM",
  },
  {
    name: "James L.",
    context: "Hanoi, Vietnam",
    before: 6.0,
    after: 7.5,
    quote: "Wish I'd found this a year earlier. Absolute game-changer.",
    avatar: "JL",
  },
  {
    name: "Emma W.",
    context: "Almaty, Kazakhstan",
    before: 6.5,
    after: 7.5,
    quote: "The progress tracking kept me motivated every single day.",
    avatar: "EW",
  },
  {
    name: "Noah C.",
    context: "São Paulo, Brazil",
    before: 5.5,
    after: 7.0,
    quote: "Reading was my nightmare. Not anymore.",
    avatar: "NC",
  },
];

const row1 = testimonials.slice(0, 4);
const row2 = testimonials.slice(4, 8);

export default function Testimonials() {
  return (
    <section className="relative py-28 max-md:py-16 overflow-hidden">
      {/* Section Header */}
      <div className="mb-16 text-center px-8 max-md:mb-12 max-md:px-5">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5">
          <div className="flex gap-0.5">
            {[...Array(5)].map((_, i) => (
              <Star key={i} size={12} weight="fill" className="text-amber-400" />
            ))}
          </div>
          <span className="text-xs font-semibold text-primary">
            Real results
          </span>
        </div>
        <h2 className="mx-auto max-w-[600px] text-[clamp(1.75rem,4vw,2.75rem)] font-black leading-tight tracking-tight text-foreground">
          Students don&apos;t just practice. They transform.
        </h2>
        <p className="mx-auto mt-4 max-w-[480px] text-lg leading-relaxed text-muted max-md:text-base">
          Join thousands who raised their IELTS band scores with Imora.
        </p>
      </div>

      {/* Scrolling Rows */}
      <div className="relative flex flex-col gap-5">
        {/* Edge fades */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-40 bg-gradient-to-r from-background to-transparent max-md:w-20" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-40 bg-gradient-to-l from-background to-transparent max-md:w-20" />

        {/* Row 1 — scrolls left */}
        <div className="marquee-row">
          <div className="marquee-track animate-marquee-left">
            {[...row1, ...row1].map((t, i) => (
              <TestimonialCard key={i} {...t} />
            ))}
          </div>
        </div>

        {/* Row 2 — scrolls right */}
        <div className="marquee-row">
          <div className="marquee-track animate-marquee-right">
            {[...row2, ...row2].map((t, i) => (
              <TestimonialCard key={i} {...t} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function TestimonialCard({
  name,
  context,
  before,
  after,
  quote,
  avatar,
}: {
  name: string;
  context: string;
  before: number;
  after: number;
  quote: string;
  avatar: string;
}) {
  const improvement = (after - before).toFixed(1);

  return (
    <div className="group relative w-[360px] shrink-0 rounded-2xl border border-border bg-white p-7 transition-all duration-500 hover:border-primary/25 hover:shadow-[0_16px_48px_rgba(46,204,113,0.08)] max-md:w-[310px]">
      {/* Score transformation */}
      <div className="mb-5 flex items-center gap-3">
        <div className="flex items-center gap-1.5 rounded-lg bg-surface/80 px-3 py-1.5">
          <span className="text-xl font-black text-foreground/30">{before.toFixed(1)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-px w-5 bg-gradient-to-r from-foreground/15 to-primary" />
          <ArrowRight size={12} weight="bold" className="text-primary" />
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-primary/8 px-3 py-1.5">
          <span className="text-xl font-black text-primary">{after.toFixed(1)}</span>
        </div>
        <span className="ml-auto rounded-full bg-gradient-to-r from-primary/10 to-emerald-400/10 px-3 py-1 text-xs font-bold text-primary ring-1 ring-primary/15">
          +{improvement}
        </span>
      </div>

      {/* Quote */}
      <p className="mb-6 text-[15px] leading-relaxed text-muted">
        &ldquo;{quote}&rdquo;
      </p>

      {/* Author */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary/15 to-emerald-400/10 text-sm font-bold text-primary ring-1 ring-primary/10">
          {avatar}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-semibold text-foreground">{name}</p>
            <SealCheck size={14} weight="fill" className="text-primary" />
          </div>
          <p className="text-xs text-muted">{context}</p>
        </div>
      </div>
    </div>
  );
}
