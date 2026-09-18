"use client";

import Link from "next/link";
import {
  Pulse,
  Anchor,
  AppleLogo,
  Brain,
  Buildings,
  Calculator,
  Camera,
  FilmSlate,
  Code,
  Compass,
  Crown,
  Factory,
  Flask,
  FrameCorners,
  GameController,
  Globe,
  GraduationCap,
  HardHat,
  Handshake,
  Heartbeat,
  Bed,
  Bank,
  Translate,
  Leaf,
  Megaphone,
  MusicNote,
  Newspaper,
  Palette,
  PawPrint,
  Airplane,
  Rocket,
  Scales,
  Shield,
  TShirt,
  Stethoscope,
  Trophy,
  Truck,
  Users,
  ForkKnife,
  Waves,
  Lightning,
  Atom,
  Robot,
  Cloud,
  Dna,
  FileLock,
  Diamond,
  HandHeart,
  Headset,
  MapTrifold,
  ChatCircle,
  Pill,
  Scan,
  Sparkle,
  Wrench,
} from "@phosphor-icons/react";

import { PageHeader } from "@/components/PageShell";
import { Badge } from "@/components/ui/badge";
import { CARD_CHIP } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import { LangSwitch, useKasbLang } from "@/components/kasb/lang-switch";
// Not from the `it.ts` barrel: it imports `content.ts`, which statically
// imports all 55 fields' dossiers, so one import of `FIELDS` for a list of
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
    uz: "Sohani tanlang — Oʻzbekistonda kam topiladigan yoki qabul davlatida ochiq kasblar. Pastda bugun ochiq eshiklar, tepada besh yildan keyin qayerda boʻlishingiz mumkin. Har bir ish: nima qilasiz, nima kerak va 29 ta qabul davlatida qancha toʻlanadi.",
    en: "Pick a field — work that is hard to find in Uzbekistan, or open to you in a destination country. The bottom row is the doors open to you today; the top is where you could be in five years. For every job: what you do, what you need, and what it pays in each of the 29 destination countries.",
  },
  sampleTag: { uz: "Daraja", en: "Level" },
  sample: {
    uz: "Maosh raqamlari ish oʻrni har bir qabul davlatida qaysi darajada turishini koʻrsatadi — 2025/26 malakali ish haqi nisbatlari asosida. Yoʻnalishlarni taqqoslash uchun; aniq summani sizga taklif qilgan ish beruvchi belgilaydi.",
    en: "The salary figures show the level a role sits at in each destination country, on 2025/26 skilled-wage gaps. Use them to compare directions — the exact number comes from the employer making you an offer.",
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
  // Read once here rather than in all fifty cards: `usePro` is a hook over the
  // shared profile query, so fifty calls are fifty subscriptions to one value.
  //
  // `loading` counts as Pro, like every other gate on the site: a chip drawn
  // while the profile is still in flight puts "PRO" on forty-nine cards in
  // front of a paying reader and then takes it away again.
  const { isPro, loading: proLoading } = usePro();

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

      {/* Four across on a wide screen — every field is live. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {FIELDS.map((field) => (
          <FieldCard
            key={field.slug}
            field={field}
            lang={lang}
            isPro={isPro || proLoading}
          />
        ))}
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

/** Glyph and hue per field — chrome, so it lives with the page, not the data. */
const LOOK: Record<FieldSlug, { icon: React.ElementType; tint: string }> = {
  it: { icon: Code, tint: "#4a90d9" },
  moliya: { icon: Bank, tint: "#10b981" },
  tibbiyot: { icon: Stethoscope, tint: "#dc6b4a" },
  talim: { icon: GraduationCap, tint: "#d4a017" },
  turizm: { icon: Compass, tint: "#0d9488" },
  qurilish: { icon: HardHat, tint: "#b45309" },
  huquq: { icon: Scales, tint: "#6366f1" },
  marketing: { icon: Megaphone, tint: "#e11d48" },
  logistika: { icon: Truck, tint: "#0891b2" },
  sanoat: { icon: Factory, tint: "#64748b" },
  kadrlar: { icon: Users, tint: "#7c3aed" },
  jurnalistika: { icon: Newspaper, tint: "#ca8a04" },
  dizayn: { icon: Palette, tint: "#db2777" },
  energetika: { icon: Lightning, tint: "#eab308" },
  aviatsiya: { icon: Airplane, tint: "#0284c7" },
  psixologiya: { icon: Brain, tint: "#9333ea" },
  tadqiqot: { icon: Flask, tint: "#059669" },
  ekologiya: { icon: Leaf, tint: "#16a34a" },
  dengiz: { icon: Anchor, tint: "#0369a1" },
  oyin: { icon: GameController, tint: "#7c3aed" },
  kino: { icon: FilmSlate, tint: "#dc2626" },
  veterinariya: { icon: PawPrint, tint: "#ea580c" },
  moda: { icon: TShirt, tint: "#be185d" },
  diplomatiya: { icon: Globe, tint: "#1d4ed8" },
  sport: { icon: Trophy, tint: "#15803d" },
  arxitektura: { icon: Buildings, tint: "#57534e" },
  aktuar: { icon: Calculator, tint: "#0f766e" },
  musiqa: { icon: MusicNote, tint: "#9333ea" },
  kosmik: { icon: Rocket, tint: "#1e3a8a" },
  mehmonxona: { icon: Bed, tint: "#b45309" },
  sotsial: { icon: Handshake, tint: "#be123c" },
  patent: { icon: FileLock, tint: "#4338ca" },
  oziqovqat: { icon: ForkKnife, tint: "#c2410c" },
  yadro: { icon: Atom, tint: "#0369a1" },
  farmatsevt: { icon: Pill, tint: "#059669" },
  radiologiya: { icon: Scan, tint: "#7c3aed" },
  klimat: { icon: Cloud, tint: "#0284c7" },
  robotika: { icon: Robot, tint: "#64748b" },
  gemmologiya: { icon: Diamond, tint: "#a21caf" },
  bioinformatika: { icon: Dna, tint: "#0891b2" },
  logopediya: { icon: ChatCircle, tint: "#db2777" },
  geologiya: { icon: MapTrifold, tint: "#92400e" },
  kiberxavfsizlik: { icon: Shield, tint: "#1e40af" },
  shahar: { icon: Buildings, tint: "#475569" },
  okyanografiya: { icon: Waves, tint: "#0e7490" },
  sanat: { icon: FrameCorners, tint: "#c026d3" },
  perfuziya: { icon: Heartbeat, tint: "#dc2626" },
  tarjimon: { icon: Translate, tint: "#2563eb" },
  fotografiya: { icon: Camera, tint: "#171717" },
  dietologiya: { icon: AppleLogo, tint: "#65a30d" },
  ergoterapiya: { icon: Pulse, tint: "#0d9f6e" },
  ai: { icon: Sparkle, tint: "#8b5cf6" },
  parvarish: { icon: HandHeart, tint: "#f472b6" },
  xizmat: { icon: Headset, tint: "#14b8a6" },
  hunar: { icon: Wrench, tint: "#f97316" },
};

/**
 * One field.
 *
 * The card is never itself locked — a reader has to be able to see what the
 * fifty landscapes are before deciding whether one is worth paying for, and a
 * grid of grey padlocks says nothing about any of them. The chip is the whole
 * signal: the free field carries none, and everything else says Pro, so the
 * shape of the offer is legible from the hub without a single card being taken
 * away.
 */
function FieldCard({ field, lang, isPro }: { field: Field; lang: Lang; isPro: boolean }) {
  const { icon: Icon, tint } = LOOK[field.slug];
  const copy = fieldCopy(field, lang);
  const locked = !canAccess(isPro, isKasbFieldFree(field.slug));

  return (
    <Link
      href={`/job/${field.slug}`}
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
        <h2 className="flex items-center gap-1.5 text-base font-semibold leading-tight tracking-tight text-foreground">
          {copy.label}
          {locked && (
            <Badge variant="secondary" className={cn(CARD_CHIP, "gap-1")}>
              <Crown className="h-2.5 w-2.5" />
              Pro
            </Badge>
          )}
        </h2>
        <p className="text-sm leading-snug text-muted-foreground">{copy.blurb}</p>
      </div>
    </Link>
  );
}

