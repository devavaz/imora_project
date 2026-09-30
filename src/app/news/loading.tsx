import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} />;
}

/**
 * Mirrors the page: header, the featured block, then a filter column beside
 * three archive rows. The feed is static data, so this is only on screen while
 * the route itself streams in.
 */
export default function NewsLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <PageShell as="main" className="space-y-0 overflow-visible">
        <div className="pb-10 pt-4 md:pb-14 md:pt-10">
          <Bar className="h-3 w-20" />
          <Bar className="mt-4 h-11 w-56 md:h-14 md:w-80" />
          <Bar className="mt-5 h-4 w-72 max-w-full" />
        </div>

        <div className="skeleton h-[420px] rounded-3xl md:h-[400px]" />

        <div className="mt-14 md:mt-20 md:grid md:grid-cols-[10.5rem_minmax(0,1fr)] md:gap-x-12 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-16">
          <div className="mb-6 flex gap-2 md:mb-0 md:flex-col">
            {[0, 1, 2].map((i) => (
              <Bar key={i} className="h-9 w-20 rounded-full md:w-full md:rounded-lg" />
            ))}
          </div>
          <div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="border-t border-border py-7 first:border-t-0">
                <Bar className="h-3 w-40" />
                <Bar className="mt-4 h-6 w-3/4" />
                <Bar className="mt-3 h-4 w-full" />
                <Bar className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      </PageShell>
    </div>
  );
}
