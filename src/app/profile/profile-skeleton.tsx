/**
 * The one profile skeleton, shared by the route fallback (`loading.tsx`) and
 * the page's own signed-in-but-unloaded state. It was two copies that had
 * drifted from each other and from the page — different column widths
 * (`340px` against the real `320px`), different gaps, and a left column two
 * cards short of what the page renders — so the layout moved twice on the way
 * in. Keep it beside the page: a card added there is a block added here.
 *
 * No `"use client"`: a plain module so the server `loading.tsx` can render it.
 */

const CARD = "pane";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Card header: the 32px icon tile and the title, over the rule. */
function CardHead({ width = "w-24" }: { width?: string }) {
  return (
    <div className="mb-3.5 flex items-center gap-2.5 border-b border-border/40 pb-3.5">
      <Bar className="h-8 w-8 rounded-lg" />
      <Bar className={`h-4 ${width}`} />
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="grid grid-cols-[1fr_320px] gap-5 max-lg:grid-cols-1 max-md:gap-4">
      {/* ── LEFT: profile, Telegram, invite, support ── */}
      <div className="flex flex-col gap-5 max-md:gap-4">
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-16" />
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="border-b border-border/50 py-3.5 last:border-0">
              <Bar className="h-3 w-24" />
              <Bar className="mt-2 h-4 w-40" />
            </div>
          ))}
        </div>

        {/* Telegram reminders — its own card, p-6 like the component */}
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 flex items-center gap-2.5">
            <Bar className="h-9 w-9 rounded-lg" />
            <div className="space-y-1.5">
              <Bar className="h-4 w-40" />
              <Bar className="h-3 w-56 max-w-full" />
            </div>
          </div>
          <Bar className="h-10 w-full rounded-lg" />
        </div>

        {/* Invite a friend */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-28" />
          <div className="space-y-3 pt-1">
            <Bar className="h-3 w-full max-w-sm" />
            <Bar className="h-3 w-2/3 max-w-[16rem]" />
            <Bar className="h-10 w-full rounded-lg" />
          </div>
        </div>

        {/* Support & legal — five link rows */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-32" />
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 border-b border-border/50 py-3.5 last:border-0">
              <Bar className="h-9 w-9 rounded-lg" />
              <Bar className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      {/* ── RIGHT: subscription, AI grading, preferences, log out ── */}
      <div className="flex flex-col gap-5 max-md:gap-4">
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-24" />
          <div className="space-y-3 pt-1">
            {[1, 2, 3].map((i) => (
              <Bar key={i} className="h-4 w-full" />
            ))}
          </div>
          <Bar className="mt-4 h-10 w-full rounded-lg" />
        </div>

        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-20" />
          <div className="space-y-4 pt-1">
            <Bar className="h-9 w-full rounded-lg" />
            <Bar className="h-9 w-full rounded-lg" />
            <Bar className="mx-auto h-3 w-40" />
            <Bar className="h-10 w-full rounded-lg" />
          </div>
        </div>

        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-24" />
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <Bar className="h-4 w-24" />
              <Bar className="h-6 w-11 rounded-full" />
            </div>
            <Bar className="h-9 w-full rounded-lg" />
          </div>
        </div>

        {/* Log out + "member since" */}
        <Bar className="h-12 w-full rounded-2xl" />
        <Bar className="-mt-1 mx-auto h-3 w-32" />
      </div>
    </div>
  );
}

export default ProfileSkeleton;
