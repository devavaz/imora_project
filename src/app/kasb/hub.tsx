"use client";

import Link from "next/link";
import {
  Activity,
  Anchor,
  Apple,
  Brain,
  Building2,
  Calculator,
  Camera,
  Clapperboard,
  Code2,
  Compass,
  Factory,
  FlaskConical,
  Frame,
  Gamepad2,
  Globe,
  GraduationCap,
  HardHat,
  HeartHandshake,
  HeartPulse,
  Hotel,
  Landmark,
  Languages,
  Leaf,
  Megaphone,
  Music2,
  Newspaper,
  Palette,
  PawPrint,
  Plane,
  Rocket,
  Scale,
  Shield,
  Shirt,
  Stethoscope,
  Trophy,
  Truck,
  Users,
  UtensilsCrossed,
  Waves,
  Zap,
  Atom,
  Bot,
  Cloud,
  Dna,
  FileKey,
  Gem,
  Map,
  MessageCircle,
  Pill,
  ScanLine,
} from "lucide-react";

import { PageHeader } from "@/components/PageShell";
import { Badge } from "@/components/ui/badge";
import { LangSwitch, useKasbLang } from "@/components/kasb/lang-switch";
// Not from the `it.ts` barrel: it imports `content.ts`, which statically
// imports all 50 fields' dossiers, so one import of `FIELDS` for a list of
// card labels pulled ~5MB of research into this client bundle.
import { FIELDS } from "@/data/kasb/fields";
import { PAY_SOURCED, type Field, type FieldSlug, type Lang } from "@/data/kasb/layout";
import { fieldCopy } from "@/data/kasb/field-copy";
import { cn } from "@/lib/utils";

/**
 * Every string the hub prints that is not a field's own copy.
 *
 * The switch beside the title has to change the page it sits on, or it reads
 * as broken to exactly the reader who reached for it. So the chrome is here,
 * the fifty cards take their words from `fieldCopy()`, and nothing on this
 * screen stays Uzbek when the reader has asked for English.
 */
const COPY = {
  title: { uz: "Kasb yoʻllari", en: "Career paths" },
  description: {
    uz: "Sohani tanlang — Oʻzbekistonda kam topiladigan yoki qabul davlatida ochiq kasblar. Pastda bugun ochiq eshiklar, tepada besh yildan keyin qayerda boʻlishingiz mumkin. Har bir ish: nima qilasiz, nima kerak va 23 ta qabul davlatida qancha toʻlanadi.",
    en: "Pick a field — work that is hard to find in Uzbekistan, or open to you in a destination country. The bottom row is the doors open to you today; the top is where you could be in five years. For every job: what you do, what you need, and what it pays in each of the 23 destination countries.",
  },
  soonTitle: { uz: "Ergoterapiya", en: "Occupational therapy" },
  soonBlurb: {
    uz: "HCPC occupational therapist — NHS va reabilitatsiya qabul davlatida, UZ da alohida roʻyxat kam.",
    en: "HCPC occupational therapist — the NHS and rehabilitation services in the destination countries; there is little separate registration in Uzbekistan.",
  },
  soon: { uz: "Tez orada", en: "Coming soon" },
  sampleTag: { uz: "Namuna", en: "Sample" },
  sample: {
    uz: "Maosh raqamlari hali manbaga ulanmagan — oʻylab topilgan. Tuzilmani koʻrsatish uchun turibdi.",
    en: "The salary figures are not wired to a source yet — they are invented. They are here to show the structure.",
  },
} as const;

/**
 * The readable half of the hub.
 *
 * A client component for one reason: the language switch beside the title.
 * Putting it here rather than only on a job panel is the whole point of the
 * change — a reader who wants the English wants it *before* they have had to
 * read fifty Uzbek cards to find the field they came for. The preference is
 * the same stored value the panels read, so the choice made here follows them
 * all the way to a job.
 */
export function KasbHub() {
  const lang = useKasbLang();
  const t = (key: keyof typeof COPY) => COPY[key][lang];

  return (
    <>
      {/* `actions` puts the switch on the title's own row, hard right — the
          slot `PageHeader` already reserves for a page-level control, and the
          only place a language choice can sit without looking like it belongs
          to the grid beneath it. */}
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<LangSwitch lang={lang} />}
      />

      {/* Four across on a wide screen. Fifty live fields and one that is not
          built yet — the placeholder is a card rather than a hidden row,
          because a missing card answers "bormi?" wrong. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {FIELDS.map((field) => (
          <FieldCard key={field.slug} field={field} lang={lang} />
        ))}
        <SoonCard lang={lang} />
      </div>

      {!PAY_SOURCED && (
        <p className="flex items-center gap-3 rounded-xl bg-module-start-surface px-4 py-2.5 text-xs text-module-start ring-1 ring-foreground/10">
          <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-xs font-bold uppercase tracking-wider">
            {t("sampleTag")}
          </span>
          <span>{t("sample")}</span>
        </p>
      )}
    </>
  );
}

/**
 * The placeholder card's chip, in the shape `/tests` already uses.
 *
 * Same component and size as the category badge on a test card, so a reader
 * moving between the two boards is reading one vocabulary rather than two.
 */
const CARD_CHIP = "text-xsmall px-1.5 py-0 font-medium";
const CHIP_NEUTRAL = "border-border/70 bg-background/50 text-muted-foreground";

/** Glyph and hue per field — chrome, so it lives with the page, not the data. */
const LOOK: Record<FieldSlug, { icon: React.ElementType; tint: string }> = {
  it: { icon: Code2, tint: "#4a90d9" },
  moliya: { icon: Landmark, tint: "#10b981" },
  tibbiyot: { icon: Stethoscope, tint: "#dc6b4a" },
  talim: { icon: GraduationCap, tint: "#d4a017" },
  turizm: { icon: Compass, tint: "#0d9488" },
  qurilish: { icon: HardHat, tint: "#b45309" },
  huquq: { icon: Scale, tint: "#6366f1" },
  marketing: { icon: Megaphone, tint: "#e11d48" },
  logistika: { icon: Truck, tint: "#0891b2" },
  sanoat: { icon: Factory, tint: "#64748b" },
  kadrlar: { icon: Users, tint: "#7c3aed" },
  jurnalistika: { icon: Newspaper, tint: "#ca8a04" },
  dizayn: { icon: Palette, tint: "#db2777" },
  energetika: { icon: Zap, tint: "#eab308" },
  aviatsiya: { icon: Plane, tint: "#0284c7" },
  psixologiya: { icon: Brain, tint: "#9333ea" },
  tadqiqot: { icon: FlaskConical, tint: "#059669" },
  ekologiya: { icon: Leaf, tint: "#16a34a" },
  dengiz: { icon: Anchor, tint: "#0369a1" },
  oyin: { icon: Gamepad2, tint: "#7c3aed" },
  kino: { icon: Clapperboard, tint: "#dc2626" },
  veterinariya: { icon: PawPrint, tint: "#ea580c" },
  moda: { icon: Shirt, tint: "#be185d" },
  diplomatiya: { icon: Globe, tint: "#1d4ed8" },
  sport: { icon: Trophy, tint: "#15803d" },
  arxitektura: { icon: Building2, tint: "#57534e" },
  aktuar: { icon: Calculator, tint: "#0f766e" },
  musiqa: { icon: Music2, tint: "#9333ea" },
  kosmik: { icon: Rocket, tint: "#1e3a8a" },
  mehmonxona: { icon: Hotel, tint: "#b45309" },
  sotsial: { icon: HeartHandshake, tint: "#be123c" },
  patent: { icon: FileKey, tint: "#4338ca" },
  oziqovqat: { icon: UtensilsCrossed, tint: "#c2410c" },
  yadro: { icon: Atom, tint: "#0369a1" },
  farmatsevt: { icon: Pill, tint: "#059669" },
  radiologiya: { icon: ScanLine, tint: "#7c3aed" },
  klimat: { icon: Cloud, tint: "#0284c7" },
  robotika: { icon: Bot, tint: "#64748b" },
  gemmologiya: { icon: Gem, tint: "#a21caf" },
  bioinformatika: { icon: Dna, tint: "#0891b2" },
  logopediya: { icon: MessageCircle, tint: "#db2777" },
  geologiya: { icon: Map, tint: "#92400e" },
  kiberxavfsizlik: { icon: Shield, tint: "#1e40af" },
  shahar: { icon: Building2, tint: "#475569" },
  okyanografiya: { icon: Waves, tint: "#0e7490" },
  sanat: { icon: Frame, tint: "#c026d3" },
  perfuziya: { icon: HeartPulse, tint: "#dc2626" },
  tarjimon: { icon: Languages, tint: "#2563eb" },
  fotografiya: { icon: Camera, tint: "#171717" },
  dietologiya: { icon: Apple, tint: "#65a30d" },
};

function FieldCard({ field, lang }: { field: Field; lang: Lang }) {
  const { icon: Icon, tint } = LOOK[field.slug];
  const copy = fieldCopy(field, lang);

  return (
    <Link
      href={`/kasb/${field.slug}`}
      className={cn(
        "group relative flex min-h-[13.5rem] flex-col overflow-hidden lg:min-h-[16rem]",
        "pane pane-interactive p-5",
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none flex flex-1 items-center justify-center opacity-60 transition-[opacity,transform] duration-300 ease-out group-hover:opacity-90 motion-safe:group-hover:scale-[1.06]"
        style={{ color: tint }}
      >
        <Icon className="h-28 w-28" strokeWidth={1.5} />
      </span>

      <div className="relative space-y-1.5">
        <span
          aria-hidden
          className="mb-1.5 block h-[3px] w-[22px] rounded-full"
          style={{ backgroundColor: tint }}
        />
        <h2 className="text-base font-semibold leading-tight tracking-tight text-foreground">
          {copy.label}
        </h2>
        <p className="text-sm leading-snug text-muted-foreground">{copy.blurb}</p>
      </div>
    </Link>
  );
}

function SoonCard({ lang }: { lang: Lang }) {
  return (
    <div className="pane relative flex min-h-[13.5rem] flex-col overflow-hidden p-5 opacity-70 lg:min-h-[16rem]">
      <div className="relative flex shrink-0 flex-wrap items-center gap-1">
        <Badge variant="outline" className={cn(CARD_CHIP, CHIP_NEUTRAL)}>
          {COPY.soon[lang]}
        </Badge>
      </div>

      <span
        aria-hidden
        className="pointer-events-none flex flex-1 items-center justify-center text-muted-foreground/40"
      >
        <Activity className="h-28 w-28" strokeWidth={1.5} />
      </span>

      <div className="relative space-y-1.5">
        <span
          aria-hidden
          className="mb-1.5 block h-[3px] w-[22px] rounded-full bg-border"
        />
        <h2 className="text-base font-semibold leading-tight tracking-tight text-foreground">
          {COPY.soonTitle[lang]}
        </h2>
        <p className="text-sm leading-snug text-muted-foreground">
          {COPY.soonBlurb[lang]}
        </p>
      </div>
    </div>
  );
}
