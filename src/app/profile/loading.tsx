import Navbar from "@/components/Navbar";

const CARD = "rounded-2xl bg-white ring-1 ring-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] max-md:rounded-xl";

/* Mirrors the /profile two-column settings layout with the shared `skeleton`
   shimmer, so the route fallback matches the page's own loading state. */
export default function ProfileLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-8 pt-8 pb-24 max-md:px-4 max-md:pt-5 max-md:pb-28">
        {/* Header */}
        <div className="mb-7 max-md:mb-5">
          <div className="h-3 w-16 rounded skeleton" />
          <div className="mt-2 h-8 w-48 rounded-lg skeleton" />
          <div className="mt-2 h-4 w-64 rounded skeleton" />
        </div>

        <div className="grid grid-cols-[1fr_340px] gap-6 max-lg:grid-cols-1 max-md:gap-4">
          {/* Left column */}
          <div className="flex flex-col gap-6 max-md:gap-4">
            <div className={`${CARD} p-6 max-md:p-4`}>
              <div className="mb-4 flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl skeleton" />
                <div className="h-5 w-24 rounded skeleton" />
              </div>
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="border-b border-border/50 py-3.5 last:border-0">
                  <div className="h-3 w-24 rounded skeleton" />
                  <div className="mt-2 h-4 w-40 rounded skeleton" />
                </div>
              ))}
            </div>
            <div className={`${CARD} p-6 max-md:p-4`}>
              <div className="mb-4 h-5 w-24 rounded skeleton" />
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 border-b border-border/50 py-3.5 last:border-0">
                  <div className="h-9 w-9 rounded-xl skeleton" />
                  <div className="h-4 w-32 rounded skeleton" />
                </div>
              ))}
            </div>
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-6 max-md:gap-4">
            <div className={`${CARD} p-6 max-md:p-4`}>
              <div className="mb-4 h-5 w-28 rounded skeleton" />
              <div className="space-y-3">
                {[1, 2, 3].map((i) => <div key={i} className="h-4 w-full rounded skeleton" />)}
              </div>
              <div className="mt-4 h-10 w-full rounded-xl skeleton" />
            </div>
            <div className={`${CARD} p-6 max-md:p-4`}>
              <div className="mb-4 h-5 w-28 rounded skeleton" />
              <div className="space-y-4">
                <div className="h-9 w-full rounded-xl skeleton" />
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
