/**
 * The one profile skeleton, shared by the route fallback (`loading.tsx`) and
 * the page's own signed-in-but-unloaded state. It was two copies that had
 * drifted from each other and from the page — different column widths
 * (a wider right column than the real one), different gaps, and a left column two
 * cards short of what the page renders — so the layout moved twice on the way
 * in. Keep it beside the page: a card added there is a block added here.
 *
 * No `"use client"`: a plain module so the server `loading.tsx` can render it.
 * That is also why it cannot import `SectionHead` — Phosphor's icons render
 * through a React context and cannot mount on the server — so the header's
 * two bars are drawn here to `SectionHead`'s measurements instead.
 */

const CARD = "pane";

function Bar({ className }: { className?: string }) {
  return <div className={`skeleton rounded ${className ?? ""}`} />;
}

/** Card header: the 14px glyph and the uppercase micro-label, no rule. */
function CardHead({ width = "w-20" }: { width?: string }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Bar className="h-3.5 w-3.5 rounded-sm" />
      <Bar className={`h-2.5 ${width}`} />
    </div>
  );
}

/** Five label/value rows at the real 52px minimum. */
function ValueRows({ n }: { n: number }) {
  return (
    <div className="-mt-1">
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          className="flex min-h-[46px] items-center justify-between gap-4 border-b border-border/60 py-2 last:border-0"
        >
          <Bar className="h-3 w-24" />
          <Bar className="h-4 w-32" />
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-4">
      {/* The account card: a cover band, the monogram breaking its edge, a
        * fact column and four stat tiles. The band is drawn as the real wash
        * rather than as a skeleton bar — it carries no content to wait for. */}
      <div className={`${CARD} overflow-hidden`}>
        <div className="h-[76px] bg-[linear-gradient(105deg,#153a41_0%,#1f5560_38%,#276b74_72%,#2f7d80_100%)] max-md:h-[68px]" />
        <div className="px-5 pb-5">
          <div className="-mt-8">
            <div className="h-[66px] w-[66px] rounded-full bg-white p-[3px]">
              <Bar className="h-full w-full rounded-full" />
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap items-start gap-x-8 gap-y-5">
            <div className="min-w-[15rem] flex-1">
              <Bar className="h-5 w-48 max-w-full" />
              <div className="mt-3 space-y-2.5">
                <Bar className="h-3 w-60 max-w-full" />
                <Bar className="h-3 w-44 max-w-full" />
                <Bar className="h-3 w-36 max-w-full" />
              </div>
            </div>
            <div className="grid w-[380px] grid-cols-2 gap-2 max-lg:w-full">
              {[0, 1, 2, 3].map((i) => (
                <Bar key={i} className={`rounded-xl ${i === 3 ? "h-[76px]" : "h-[62px]"}`} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-4 max-lg:grid-cols-1">
      {/* ── LEFT: profile, preferences, support ── */}
      <div className="flex flex-col gap-4">
        {/* Profile — label left, value right */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-14" />
          <ValueRows n={5} />
        </div>

        {/* Preferences — one toggle row */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-24" />
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <Bar className="h-4 w-28" />
              <Bar className="h-3 w-52 max-w-full" />
            </div>
            <Bar className="h-6 w-11 shrink-0 rounded-full" />
          </div>
        </div>

        {/* Support — three link rows; legal moved to the page footer */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-16" />
          <div className="-mt-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 border-b border-border/60 py-3 last:border-0">
                <Bar className="h-4 w-4 shrink-0 rounded-sm" />
                <div className="flex-1 space-y-1.5">
                  <Bar className="h-3.5 w-24" />
                  <Bar className="h-2.5 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── RIGHT: AI grading, Telegram, invite, log out ── */}
      <div className="flex flex-col gap-4">
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-20" />
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <Bar className="h-3.5 w-full" />
                <Bar className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
          <Bar className="mt-4 h-3 w-44" />
        </div>

        {/* Telegram reminders — SectionHead's geometry now, not its own */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-32" />
          <div className="space-y-3">
            <Bar className="h-3 w-full" />
            <Bar className="h-3 w-3/4" />
            <Bar className="h-11 w-full rounded-lg" />
          </div>
        </div>

        {/* Invite a friend — two reward tiles over one button */}
        <div className={`${CARD} p-5 max-md:p-4`}>
          <CardHead width="w-28" />
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Bar className="h-[62px] rounded-xl" />
              <Bar className="h-[62px] rounded-xl" />
            </div>
            <Bar className="h-10 w-full rounded-xl" />
          </div>
        </div>

        {/* Log out — a bordered row, not a pane */}
        <Bar className="h-[46px] w-full rounded-xl" />
      </div>
      </div>

      {/* Privacy · Terms · Refunds */}
      <Bar className="mx-auto h-3 w-40" />
    </div>
  );
}

export default ProfileSkeleton;
