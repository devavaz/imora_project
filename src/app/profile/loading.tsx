import Navbar from "@/components/Navbar";

const CARD = "rounded-2xl bg-white ring-1 ring-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] max-md:rounded-xl";

/* Mirrors the /profile two-column settings layout with the shared `skeleton`
   shimmer, so the route fallback matches the page's own loading state. */
export default function ProfileLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5 max-md:pb-28">
        <div className="mb-6 flex items-center gap-4 max-md:mb-5">
          <div className="h-12 w-12 rounded-2xl skeleton max-md:h-11 max-md:w-11" />
          <div className="space-y-2">
            <div className="h-6 w-40 rounded-lg skeleton" />
            <div className="h-4 w-48 rounded skeleton" />
          </div>
        </div>

        <div className="grid grid-cols-[1fr_320px] gap-5 max-lg:grid-cols-1 max-md:gap-4">
          <div className="flex flex-col gap-5 max-md:gap-4">
            <div className={`${CARD} p-5 max-md:p-4`}>
              <div className="mb-3.5 flex items-center gap-2.5 border-b border-border/40 pb-3.5">
                <div className="h-8 w-8 rounded-lg skeleton" />
                <div className="h-4 w-20 rounded skeleton" />
              </div>
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="border-b border-border/50 py-3.5 last:border-0">
                  <div className="h-3 w-24 rounded skeleton" />
                  <div className="mt-2 h-4 w-40 rounded skeleton" />
                </div>
              ))}
            </div>
            <div className={`${CARD} p-5 max-md:p-4`}>
              <div className="mb-3.5 h-4 w-28 rounded skeleton" />
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 border-b border-border/50 py-3.5 last:border-0">
                  <div className="h-9 w-9 rounded-xl skeleton" />
                  <div className="h-4 w-32 rounded skeleton" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-5 max-md:gap-4">
            <div className={`${CARD} p-5 max-md:p-4`}>
              <div className="mb-3.5 h-4 w-28 rounded skeleton" />
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-4 w-full rounded skeleton" />
                ))}
              </div>
              <div className="mt-4 h-12 w-full rounded-xl skeleton" />
            </div>
            <div className={`${CARD} p-5 max-md:p-4`}>
              <div className="mb-3.5 h-4 w-24 rounded skeleton" />
              <div className="space-y-4">
                <div className="h-9 w-full rounded-xl skeleton" />
                <div className="h-6 w-full rounded skeleton" />
              </div>
            </div>
            <div className="h-12 w-full rounded-2xl skeleton" />
          </div>
        </div>
      </main>
    </div>
  );
}
