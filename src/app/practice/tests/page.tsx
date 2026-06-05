"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import {
  Clock,
  Info,
  Target,
  Star,
  X,
  Rocket,
  Trophy,
  Sparkle,
  ArrowRight,
  Stack,
  Exam,
} from "@phosphor-icons/react";

/* ─── Shape (matches seed-content.ts) ─── */
interface PracticeTest {
  id: string;
  kind: "predicted" | "preppy";
  name: string;
  modules: number;
  duration: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topicFilter: string | null;
  iconKey: "rocket" | "target" | "trophy" | "sparkle" | "star";
  palette: "blue" | "coral" | "amber" | "violet" | "emerald";
  description: string;
  order: number;
}

const ICON_MAP = { rocket: Rocket, target: Target, trophy: Trophy, sparkle: Sparkle, star: Star };

const DIFFICULTY_TAG: Record<PracticeTest["difficulty"], string> = {
  Easy: "text-forest",
  Medium: "text-gold",
  Hard: "text-claret",
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function buildHref(test: PracticeTest) {
  const base = "/practice/exam";
  const params = new URLSearchParams();
  params.set("test", test.id);
  return `${base}?${params.toString()}`;
}

/* ─── Page ─── */
export default function PracticeTests() {
  const [tests, setTests] = useState<PracticeTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [dismissNotice, setDismissNotice] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, "practice_tests"), orderBy("order", "asc")));
        if (cancelled) return;
        setTests(snap.docs.map((d) => d.data() as PracticeTest));
      } catch (err) {
        console.error("Failed to load practice tests:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const predicted = tests.filter((t) => t.kind === "predicted");
  const preppy = tests.filter((t) => t.kind === "preppy");

  return (
    <div className="text-ink">
      {/* ── Header hero ── */}
      <section className="paper-grain mb-6 overflow-hidden rounded-lg border border-rule-strong shadow-[0_1px_3px_rgba(30,27,22,0.04),0_14px_36px_-18px_rgba(30,27,22,0.22)] max-md:mb-4">
        <div className="grid grid-cols-[1.6fr_1fr] gap-0 max-lg:grid-cols-1">
          <div className="relative border-r border-rule px-8 py-8 max-lg:border-b max-lg:border-r-0 max-md:px-5 max-md:py-5">
            <span className="pointer-events-none absolute left-5 top-5 h-5 w-5 border-l border-t border-gold/40" />
            <div className="flex items-center gap-2">
              <Exam size={14} weight="duotone" className="text-gold" />
              <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-ink-faint">
                Examination Hall
              </span>
            </div>
            <h1 className="mt-3 font-display text-[40px] font-light leading-[1.05] tracking-[-0.01em] text-ink max-md:text-[28px]">
              Sit a full mock.
              <br />
              <span className="italic text-ink-soft">Find your real band.</span>
            </h1>
            <p className="mt-3 max-w-[440px] font-reading text-[14.5px] leading-[1.65] text-ink-soft max-md:text-[13px]">
              Timed and band-scored to the rhythm of the Academic IELTS. Bring water, headphones,
              and a clear two hours.
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-rule bg-paper-2/30">
            <Kpi label="Predicted" value={String(predicted.length)} />
            <Kpi label="Practice" value={String(preppy.length)} />
            <Kpi label="Per test" value="~2h" />
          </div>
        </div>
      </section>

      {/* ── Calibration disclaimer ── */}
      {!dismissNotice && (
        <div className="relative mb-6 flex items-start gap-3 rounded-lg border border-gold/30 bg-gold/[0.05] p-4 max-md:mb-4 max-md:p-3">
          <button
            onClick={() => setDismissNotice(true)}
            className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-paper-2 hover:text-ink"
            aria-label="Dismiss"
          >
            <X size={12} weight="bold" />
          </button>
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-gold">
            <Info size={13} weight="duotone" />
          </div>
          <div className="pr-8 max-md:pr-6">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-gold">Calibration notice</h3>
            <p className="font-reading text-[13.5px] leading-[1.6] text-ink-soft max-md:text-[12.5px]">
              These tests track the difficulty curve of recent IELTS exams — typically{" "}
              <span className="font-medium text-claret">harder</span> than official practice. Bands here usually
              run about half a band below official IELTS mocks.
            </p>
          </div>
        </div>
      )}

      {/* ── Loading ── */}
      {loading && (
        <div className="mb-10 grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1 max-md:gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-[210px] animate-pulse rounded-lg bg-paper-2" />
          ))}
        </div>
      )}

      {/* ── Empty ── */}
      {!loading && tests.length === 0 && (
        <div className="mb-10 rounded-lg border border-dashed border-rule-strong bg-paper/60 p-12 text-center">
          <Exam size={32} weight="duotone" className="mx-auto mb-3 text-ink-faint" />
          <h3 className="font-display text-[18px] text-ink">No tests yet</h3>
          <p className="mt-1 font-reading text-[13px] italic text-ink-soft">
            Run <code className="font-sans text-[11px] not-italic rounded bg-paper-2 px-1.5 py-0.5">npm run seed:content</code> to populate
            practice tests.
          </p>
        </div>
      )}

      {/* ── Predicted Score Series ── */}
      {predicted.length > 0 && (
        <section className="mb-10 max-md:mb-6">
          <SectionHeader label="Predicted Band Series" tag="Hard" description="Tuned to mirror recent test forms — sit these when you want a realistic band." />
          <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1 max-md:gap-3">
            {predicted.map((test, i) => {
              const Icon = ICON_MAP[test.iconKey] ?? Rocket;
              return <TestCard key={test.id} test={test} index={i} Icon={Icon} onStart={() => router.push(buildHref(test))} />;
            })}
          </div>
        </section>
      )}

      {/* ── Standard Practice Papers ── */}
      {preppy.length > 0 && (
        <section className="mb-10 max-md:mb-6">
          <SectionHeader label="Standard Practice Papers" tag={`${preppy.length} papers`} description="Foundation-level mocks for pacing and stamina." />
          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 max-md:gap-3">
            {preppy.map((paper, i) => {
              const Icon = ICON_MAP[paper.iconKey] ?? Star;
              return <PaperRow key={paper.id} paper={paper} index={i} Icon={Icon} onStart={() => router.push(buildHref(paper))} />;
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/* ─── Building blocks ─── */
function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-center px-5 py-6 max-md:px-3 max-md:py-4">
      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-faint">{label}</span>
      <span className="mt-1 font-display text-[30px] font-light leading-none text-ink tabular-nums max-md:text-[22px]">
        {value}
      </span>
    </div>
  );
}

function SectionHeader({ label, tag, description }: { label: string; tag: string; description?: string }) {
  return (
    <div className="mb-5 max-md:mb-3.5">
      <div className="flex items-center gap-3">
        <h2 className="font-display text-[22px] font-light text-ink max-md:text-[18px]">{label}</h2>
        <span className="h-px flex-1 bg-rule-strong" />
        <span className="rounded-full border border-rule-strong bg-paper px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-ink-soft">
          {tag}
        </span>
      </div>
      {description && <p className="mt-1.5 font-reading text-[13px] italic text-ink-soft max-md:text-[12px]">{description}</p>}
    </div>
  );
}

function TestCard({
  test,
  index,
  Icon,
  onStart,
}: {
  test: PracticeTest;
  index: number;
  Icon: typeof Rocket;
  onStart: () => void;
}) {
  return (
    <article className="paper-grain group relative flex flex-col overflow-hidden rounded-lg border border-rule-strong p-5 shadow-[0_1px_3px_rgba(30,27,22,0.03)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_-20px_rgba(30,27,22,0.32)] max-md:p-4">
      <span className="pointer-events-none absolute right-4 top-3 font-display text-[34px] font-light italic text-rule-strong/80 transition-colors group-hover:text-gold/50">
        {ROMAN[index] ?? index + 1}
      </span>
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rule-strong bg-paper-2/50 text-navy transition-transform duration-300 group-hover:-rotate-6 max-md:h-10 max-md:w-10">
          <Icon size={20} weight="duotone" />
        </div>
      </div>

      <h3 className="mt-4 font-display text-[19px] leading-tight text-ink max-md:text-[17px]">{test.name}</h3>
      {test.description && (
        <p className="mt-1 line-clamp-2 font-reading text-[13px] leading-snug text-ink-soft max-md:text-[12.5px]">
          {test.description}
        </p>
      )}

      <div className="mt-4 flex items-center gap-4 border-t border-rule pt-3 max-md:mt-3 max-md:gap-3 max-md:pt-2.5">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
          <Clock size={12} weight="duotone" className="text-gold" />
          {test.duration}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
          <Stack size={12} weight="duotone" className="text-ink-faint" />
          {test.modules} {test.modules === 1 ? "module" : "modules"}
        </span>
        <span className={`ml-auto text-[9.5px] font-bold uppercase tracking-[0.14em] ${DIFFICULTY_TAG[test.difficulty]}`}>
          {test.difficulty}
        </span>
      </div>

      <button
        onClick={onStart}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-navy py-2.5 font-display text-[14px] tracking-wide text-paper transition-all hover:bg-navy-hover active:scale-[0.98] max-md:mt-3 max-md:py-2"
      >
        Begin Examination
        <ArrowRight size={12} weight="bold" className="text-gold/80 transition-transform group-hover:translate-x-0.5" />
      </button>
    </article>
  );
}

function PaperRow({
  paper,
  index,
  Icon,
  onStart,
}: {
  paper: PracticeTest;
  index: number;
  Icon: typeof Star;
  onStart: () => void;
}) {
  return (
    <article className="group flex items-center justify-between gap-4 rounded-lg border border-rule-strong bg-paper p-4 shadow-[0_1px_3px_rgba(30,27,22,0.03)] transition-all hover:shadow-[0_10px_30px_-16px_rgba(30,27,22,0.3)] max-md:p-3">
      <div className="flex min-w-0 items-center gap-3.5 max-md:gap-2.5">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rule-strong bg-paper-2/50 text-navy max-md:h-9 max-md:w-9">
          <Icon size={17} weight="duotone" />
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-rule-strong bg-paper font-display text-[8px] italic text-gold">
            {ROMAN[index] ?? index + 1}
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display text-[16px] text-ink max-md:text-[14px]">{paper.name}</h3>
            <span className={`shrink-0 text-[9px] font-bold uppercase tracking-[0.14em] ${DIFFICULTY_TAG[paper.difficulty]}`}>
              {paper.difficulty}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-1 font-reading text-[12px] italic text-ink-soft max-md:text-[11.5px]">
            {paper.description}
          </p>
          <div className="mt-1 flex items-center gap-2.5 text-[10.5px] font-medium text-ink-faint">
            <span className="flex items-center gap-1">
              <Clock size={10} weight="duotone" />
              {paper.duration}
            </span>
            <span className="text-rule-strong">·</span>
            <span className="flex items-center gap-1">
              <Stack size={10} weight="duotone" />
              {paper.modules} modules
            </span>
          </div>
        </div>
      </div>

      <button
        onClick={onStart}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-md bg-navy px-4 font-display text-[13px] tracking-wide text-paper transition-all hover:bg-navy-hover active:scale-[0.97] max-md:h-9 max-md:px-3"
      >
        Begin
        <ArrowRight size={12} weight="bold" className="text-gold/80" />
      </button>
    </article>
  );
}
