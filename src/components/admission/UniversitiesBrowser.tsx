"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Bookmark, ChevronDown, Search } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  formatBand,
  UNI_TYPE_LABEL,
  UNIVERSITIES,
  universityCountries,
  type University,
} from "@/lib/admission/universities";
import {
  BookmarkButton,
  CONTROL_ACTIVE,
  CONTROL_BASE,
  CONTROL_QUIET,
  FOCUS_RING,
  LogoTile,
  useSavedUniversities,
} from "@/components/admission/universities-shared";

type SortKey = "featured" | "band-asc" | "band-desc" | "name";

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "featured", label: "Featured" },
  { value: "band-asc", label: "IELTS: low to high" },
  { value: "band-desc", label: "IELTS: high to low" },
  { value: "name", label: "Name A–Z" },
];

function Select({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
}) {
  return (
    <div className="group relative">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          CONTROL_BASE,
          CONTROL_QUIET,
          "h-10 appearance-none pl-4 pr-9 text-foreground active:scale-100",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70 transition-colors group-hover:text-foreground" />
    </div>
  );
}

function UniversityCard({
  uni,
  saved,
  onToggleSaved,
}: {
  uni: University;
  saved: boolean;
  onToggleSaved: () => void;
}) {
  const rate = uni.admissions.acceptanceRate;

  return (
    <div className="pane pane-interactive group relative flex flex-col p-5 sm:p-6">
      {/* Full-card hit target — keeps the bookmark button a sibling of the
          link rather than nested inside it. */}
      <Link
        href={`/admission/universities/${uni.id}`}
        aria-label={`View ${uni.name}`}
        className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40"
      />

      <div className="pointer-events-none relative z-10 mb-5 flex items-start gap-4">
        <LogoTile uni={uni} />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight text-foreground">
            {uni.name}
          </h3>
          <p className="mt-1 truncate text-[13px] text-muted-foreground">
            {uni.city}, {uni.country}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-muted-foreground/70">
            {UNI_TYPE_LABEL[uni.type]}
            {uni.ranking ? ` · ${uni.ranking}` : ""}
          </p>
        </div>
        <BookmarkButton
          saved={saved}
          onToggle={onToggleSaved}
          label={uni.name}
          className="pointer-events-auto -mr-1.5 -mt-1.5"
        />
      </div>

      <div className="pointer-events-none relative z-10 mt-auto flex items-end justify-between gap-4 border-t border-border/30 pt-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
            IELTS overall
          </p>
          <p className="mt-1 text-[20px] font-semibold tabular-nums leading-none text-foreground">
            {formatBand(uni.ielts.overall)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
            Acceptance rate
          </p>
          <p className="mt-1 text-[20px] font-semibold tabular-nums leading-none text-foreground">
            {rate != null ? `${rate}%` : "—"}
          </p>
        </div>
      </div>
    </div>
  );
}

export function UniversitiesBrowser() {
  const [scope, setScope] = useState<"all" | "saved">("all");
  const [country, setCountry] = useState("all");
  const [query, setQuery] = useState("");
  const [maxBand, setMaxBand] = useState("all");
  const [sort, setSort] = useState<SortKey>("featured");

  const { saved, toggle } = useSavedUniversities();
  const countries = useMemo(() => universityCountries(), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const bandCeiling = maxBand === "all" ? null : Number(maxBand);

    const list = UNIVERSITIES.filter((u) => {
      if (scope === "saved" && !saved.includes(u.id)) return false;
      if (country !== "all" && u.countryCode !== country) return false;
      if (bandCeiling != null && u.ielts.overall > bandCeiling) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        u.academics.popularPrograms.some((p) => p.toLowerCase().includes(q))
      );
    });

    if (sort === "featured") return list; // curated catalog order
    return list.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const diff = a.ielts.overall - b.ielts.overall;
      if (diff !== 0) return sort === "band-desc" ? -diff : diff;
      return a.name.localeCompare(b.name);
    });
  }, [scope, saved, country, query, maxBand, sort]);

  const resetFilters = () => {
    setScope("all");
    setCountry("all");
    setQuery("");
    setMaxBand("all");
  };

  return (
    <div className="animate-in fade-in-50 space-y-6 duration-200">
      <div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground">
          Universities
        </h1>
        <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-muted-foreground">
          Find where your IELTS band already gets you in — entry requirements, costs and
          intakes for {UNIVERSITIES.length} destinations.
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-fit items-center gap-1 rounded-full bg-black/[0.05] p-1">
          {([
            { key: "all", label: "All universities", count: UNIVERSITIES.length },
            { key: "saved", label: "Saved", count: saved.length },
          ] as const).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setScope(item.key)}
              aria-pressed={scope === item.key}
              className={cn(
                CONTROL_BASE,
                "h-8 px-3.5 font-semibold",
                scope === item.key
                  ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.05]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.key === "saved" && (
                <Bookmark className={cn("h-3.5 w-3.5", saved.length > 0 && "fill-current")} />
              )}
              {item.label}
              <span
                className={cn(
                  "tabular-nums",
                  scope === item.key ? "text-muted-foreground/70" : "text-muted-foreground/50",
                )}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-56 lg:w-64">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/50" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search universities…"
              className={cn(
                "h-10 w-full rounded-full bg-card pl-11 pr-4 text-[13px] text-foreground",
                "shadow-[0_0_0_1px_rgb(0_0_0/0.06)] transition-shadow",
                "placeholder:text-muted-foreground/60 hover:shadow-[0_0_0_1px_rgb(0_0_0/0.14)]",
                FOCUS_RING,
              )}
            />
          </div>
          <div className="flex items-center gap-2">
            <Select
              ariaLabel="Filter by your IELTS band"
              value={maxBand}
              onChange={setMaxBand}
              options={[
                { value: "all", label: "Any band" },
                { value: "6", label: "My band 6.0" },
                { value: "6.5", label: "My band 6.5" },
                { value: "7", label: "My band 7.0" },
                { value: "7.5", label: "My band 7.5" },
              ]}
            />
            <Select
              ariaLabel="Sort universities"
              value={sort}
              onChange={(v) => setSort(v as SortKey)}
              options={SORTS}
            />
          </div>
        </div>
      </div>

      {/* Country chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setCountry("all")}
          aria-pressed={country === "all"}
          className={cn(
            CONTROL_BASE,
            "h-8 px-3.5",
            country === "all" ? CONTROL_ACTIVE : CONTROL_QUIET,
          )}
        >
          All countries
        </button>
        {countries.map((c) => (
          <button
            key={c.code}
            type="button"
            onClick={() => setCountry(c.code)}
            aria-pressed={country === c.code}
            className={cn(
              CONTROL_BASE,
              "h-8 gap-1.5 px-3.5",
              country === c.code ? CONTROL_ACTIVE : CONTROL_QUIET,
            )}
          >
            {c.label}
            <span
              className={cn(
                "tabular-nums",
                country === c.code ? "text-background/60" : "text-muted-foreground/60",
              )}
            >
              {c.count}
            </span>
          </button>
        ))}
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="pane px-6 py-16 text-center">
          <p className="text-[15px] font-semibold text-foreground">
            {scope === "saved" && saved.length === 0
              ? "Nothing saved yet"
              : "No universities match"}
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            {scope === "saved" && saved.length === 0
              ? "Tap the bookmark on any university to keep it here for later."
              : "Try another country, or widen the band filter."}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className={cn(
              CONTROL_BASE,
              "mt-6 h-9 bg-brand-primary px-4 font-semibold text-white hover:bg-brand-wine",
            )}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
              {country === "all"
                ? scope === "saved"
                  ? "Saved universities"
                  : "All universities"
                : countries.find((c) => c.code === country)?.label}
            </h2>
            <span className="text-[12px] tabular-nums text-muted-foreground/60">
              {filtered.length} {filtered.length === 1 ? "result" : "results"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filtered.map((uni) => (
              <UniversityCard
                key={uni.id}
                uni={uni}
                saved={saved.includes(uni.id)}
                onToggleSaved={() => toggle(uni.id)}
              />
            ))}
          </div>

          <p className="pt-1 text-[12px] leading-relaxed text-muted-foreground/60">
            Bands are typical published minima for international applicants. Always confirm
            requirements on the university&apos;s own site before applying.
          </p>
        </>
      )}
    </div>
  );
}
