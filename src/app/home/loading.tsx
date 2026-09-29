import { Fragment } from "react";
import Navbar from "@/components/Navbar";
import { Compass, Polygon } from "@phosphor-icons/react/dist/ssr";

/* Mirrors the real /home layout (src/app/home/page.tsx) exactly — same chrome,
   same Card headers, and the same `skeleton` shimmer blocks the page renders in
   its own loading state — so the route fallback is indistinguishable from the
   page's in-component loading. Keep in sync with page.tsx if the layout changes. */

function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`pane overflow-hidden ${className}`}>
      {children}
    </div>
  );
}

function CardHeader({
  icon,
  label,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
      <div className="flex items-center gap-2 max-md:gap-1.5">
        {icon}
        <span className="text-sm font-bold text-foreground max-md:text-xs">{label}</span>
      </div>
      {badge}
    </div>
  );
}

export default function HomeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto relative max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">
        {/* Greeting + Stats */}
        <div className="mb-5 flex items-center justify-between gap-4 max-md:mb-4 max-md:flex-col max-md:items-start max-md:gap-2">
          <div>
            <div className="h-7 w-52 rounded-lg skeleton max-md:h-6 max-md:w-40" />
            <div className="mt-2 h-4 w-44 rounded-lg skeleton max-md:hidden" />
          </div>
          {/* Five pills: XP · Level · lessons · pts · streak (matches page.tsx) */}
          <div className="flex gap-2 max-md:w-full">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-8 w-20 rounded-full skeleton max-md:h-7 max-md:flex-1" />
            ))}
          </div>
        </div>

        {/* Goals grid */}
        <div className="mb-6 grid grid-cols-4 gap-4 max-md:mb-4 max-md:grid-cols-2 max-md:gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[136px] rounded-2xl skeleton max-md:h-[116px]" />
          ))}
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-12 gap-5 max-md:grid-cols-1 max-md:gap-3">
          {/* LEFT COLUMN */}
          <div className="col-span-8 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">
            {/* Today's Plan — no header divider, and the hero leads with type
                rather than an icon plate. Mirrors today-route.tsx. */}
            <Card>
              <div className="px-5 pb-4 pt-5 max-md:px-3.5 max-md:pb-3.5 max-md:pt-4">
                <div className="mb-3 flex items-start justify-between gap-3 max-md:mb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Compass size={16} weight="duotone" className="text-primary" />
                      <span className="text-sm font-bold text-foreground max-md:text-[13px]">
                        Today&apos;s Plan
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-28 rounded-full skeleton" />
                  </div>
                  <span className="tag">Recommended</span>
                </div>
                <div className="rounded-xl bg-surface/40 px-4 py-3.5 max-md:px-3.5 max-md:py-3">
                  <div className="h-3 w-24 rounded-full skeleton" />
                  <div className="mt-2.5 flex items-end justify-between gap-4">
                    <div className="flex-1 space-y-2">
                      <div className="h-5 w-52 rounded-lg skeleton max-md:w-36" />
                      <div className="h-2.5 w-28 rounded-full skeleton" />
                    </div>
                    <div className="h-9 w-24 rounded-lg skeleton max-md:hidden" />
                  </div>
                </div>
              </div>
            </Card>

            {/* Practice accuracy — what to sharpen next */}
            <Card>
              <div className="flex items-start justify-between gap-4 border-b border-border/30 px-6 py-5 max-md:px-3.5 max-md:py-4">
                <div>
                  <div className="h-3 w-28 rounded skeleton" />
                  <div className="mt-2 h-5 w-40 rounded skeleton" />
                </div>
                <div className="h-6 w-32 rounded-full skeleton" />
              </div>
              <div className="p-6 max-md:p-3.5">
                <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 max-md:gap-y-6">
                  {[0, 1].map((p) => (
                    <div key={p}>
                      <div className="mb-5 h-4 w-44 rounded skeleton" />
                      <div className="grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-4">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                          <Fragment key={i}>
                            <div className="h-3 w-full rounded skeleton" />
                            <div className="h-2.5 w-full rounded-full skeleton" />
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-span-4 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">
            {/* Streak & Daily Rewards */}
            <Card>
              <div className="p-6 max-md:p-3.5">
                <div className="flex items-center justify-between">
                  <div className="h-10 w-16 rounded-lg skeleton max-md:h-8" />
                  <div className="h-6 w-20 rounded-full skeleton" />
                </div>
                <div className="mt-3 h-4 w-48 rounded-lg skeleton max-md:mt-2" />
                <div className="mt-5 grid grid-cols-7 gap-2 max-md:mt-3">
                  {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <div className="h-9 w-9 rounded-full skeleton max-md:h-8 max-md:w-8" />
                      <div className="h-2.5 w-5 rounded skeleton" />
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Skill bands — header tag, then the 2×2 ring grid. Mirrors
                home-client.tsx's own loading state for this card. */}
            <Card>
              <CardHeader
                icon={<Polygon size={16} weight="duotone" className="text-primary" />}
                label="Skill bands"
                badge={<div className="h-6 w-28 rounded-full skeleton" />}
              />
              <div className="px-4 pb-4 pt-3 max-md:px-3.5">
                <div className="grid grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-32 rounded-lg skeleton" />
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
