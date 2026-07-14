"use client";

import { useState } from "react";
import { CaretDown, ChatCircleDots } from "@phosphor-icons/react";

const faqs = [
  {
    question: "Is this for beginners or advanced students?",
    answer:
      "Both! Our adaptive engine adjusts question difficulty based on your performance. Whether you're starting from scratch or aiming for Band 8+, the practice meets you at your level.",
  },
  {
    question: "How does Get9 know my level?",
    answer:
      "When you start, you'll take a short diagnostic quiz. From there, our algorithm continuously tracks your accuracy and speed to calibrate difficulty in real time.",
  },
  {
    question: "Does it cover the full Academic IELTS?",
    answer:
      "Yes — every section is covered: Listening, Reading, Writing, and Speaking for Academic IELTS. Content is updated regularly to match the latest official IELTS test format and band descriptors.",
  },
  {
    question: "How is this different from Khan Academy or prep books?",
    answer:
      "Unlike static resources, Get9 adapts to you. It identifies your weak areas, serves targeted practice, and tracks progress with predicted band updates — all in one place.",
  },
  {
    question: "Can parents or tutors track progress?",
    answer:
      "Absolutely. Parents and tutors can view detailed dashboards showing band trends, time spent, and skill-level breakdowns to guide study sessions effectively.",
  },
  {
    question: "Is Get9 free?",
    answer:
      "Free includes one full test from every category, one drill per question type, and one vocabulary card. Pro unlocks the full library — every paper, drill, and deck.",
  },
  {
    question: "How can I contact the team?",
    answer:
      "Message us on Telegram at @askget9 — we typically respond within a few hours. For billing, send payment receipts there too so we can activate Pro quickly.",
  },
];

export default function FAQ() {
  return (
    <section
      className="relative overflow-hidden px-8 py-28 max-md:px-5 max-md:py-16"
      style={{
        background: [
          "radial-gradient(ellipse 80% 60% at 10% 20%, rgba(46,204,113,0.08) 0%, transparent 60%)",
          "radial-gradient(ellipse 60% 80% at 90% 80%, rgba(16,185,129,0.07) 0%, transparent 55%)",
          "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(46,204,113,0.04) 0%, transparent 70%)",
          "radial-gradient(ellipse 70% 40% at 80% 10%, rgba(39,174,96,0.06) 0%, transparent 50%)",
          "radial-gradient(ellipse 40% 60% at 20% 90%, rgba(52,211,153,0.06) 0%, transparent 50%)",
          "linear-gradient(180deg, #ffffff 0%, #f5fcf7 50%, #ffffff 100%)",
        ].join(", "),
      }}
    >
      <div className="mx-auto max-w-[720px]">
        {/* Header */}
        <div className="mb-14 text-center max-md:mb-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5">
            <ChatCircleDots size={14} weight="fill" className="text-primary" />
            <span className="text-xs font-semibold uppercase tracking-widest text-primary">
              Got questions?
            </span>
          </div>
          <h2 className="text-[clamp(1.75rem,4vw,2.5rem)] font-black tracking-tight text-foreground">
            Frequently Asked Questions
          </h2>
          <p className="mx-auto mt-3 max-w-[480px] text-base leading-relaxed text-muted">
            Everything you need to know about Get9.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {faqs.map((faq, index) => (
            <AccordionItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
              index={index + 1}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function AccordionItem({
  question,
  answer,
  index,
}: {
  question: string;
  answer: string;
  index: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`rounded-xl border bg-white transition-all duration-300 ${open ? "border-primary/25 shadow-[0_4px_20px_rgba(46,204,113,0.06)]" : "border-border hover:border-primary/15"}`}>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-4 px-6 py-5 text-left max-md:px-5 max-md:py-4"
      >
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold transition-colors ${open ? "bg-primary text-white" : "bg-surface text-muted"}`}>
          {index}
        </span>
        <span className="flex-1 text-[15px] font-semibold text-foreground">
          {question}
        </span>
        <CaretDown
          size={18}
          weight="bold"
          className={`shrink-0 text-muted transition-transform duration-300 ${open ? "rotate-180 text-primary" : ""}`}
        />
      </button>

      <div
        className={`grid transition-all duration-300 ease-in-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <p className="px-6 pb-5 pl-[72px] text-[15px] leading-relaxed text-muted max-md:px-5 max-md:pl-[64px] max-md:pb-4">
            {answer}
          </p>
        </div>
      </div>
    </div>
  );
}
