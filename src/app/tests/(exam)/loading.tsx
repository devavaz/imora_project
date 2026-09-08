function Bar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div style={style} className={`skeleton rounded ${className ?? ""}`} />;
}

/**
 * Mirrors `CdExamShell` — the reconstruction of the Inspera player Reading,
 * Listening and Writing all render inside. The measurements are that file's,
 * not new ones: 56px header on a 1px `#c1c1c1` rule, a 16px page inset, the
 * `#f1f2ed` part banner, and the 53.5px navigator with the tick block flush
 * right. It drew a generic app top bar and a two-column grid before, which is
 * nothing the exam has looked like since the shell shipped.
 */
export default function ExamLoading() {
  return (
    <div className="relative flex h-screen min-h-screen flex-col overflow-hidden bg-white max-md:h-[100dvh]">
      {/* Header — mark, ID block, status icons */}
      <div
        className="relative z-30 flex shrink-0 items-center"
        style={{ height: 56, paddingLeft: 15, paddingRight: 20, borderBottom: "1px solid #c1c1c1" }}
      >
        <Bar className="h-7 w-16" />
        <div className="min-w-0 space-y-1.5" style={{ marginLeft: 27 }}>
          <Bar className="h-3.5 w-28" />
          <Bar className="h-3 w-20" />
        </div>
        <div className="ml-auto flex shrink-0 items-center" style={{ gap: 12 }}>
          <Bar className="h-7 w-7" />
          <Bar className="h-7 w-7" />
          <Bar className="h-7 w-7" />
        </div>
      </div>

      {/* Body — one scroll region, 16px inset */}
      <div className="min-h-0 flex-1 overflow-hidden" style={{ padding: 16 }}>
        {/* Part banner */}
        <div style={{ background: "#f1f2ed", border: "1px solid #d5d5d5", padding: "14px 18px" }}>
          <Bar className="h-[18px] w-40" />
          <Bar className="mt-1.5 h-[15px] w-3/4 max-w-xl" />
        </div>

        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          {/* Passage / audio context */}
          <div className="space-y-2">
            <Bar className="mb-3 h-5 w-1/2" />
            {Array.from({ length: 14 }).map((_, i) => (
              <Bar key={i} className={`h-3.5 ${i % 4 === 3 ? "w-3/4" : "w-full"}`} />
            ))}
          </div>

          {/* Questions */}
          <div className="space-y-4">
            <Bar className="h-[17px] w-2/3" />
            <Bar className="h-3.5 w-full" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 pt-1">
                <Bar className="h-3.5 flex-1" />
                {/* The answer box is 144 x 23, square. */}
                <Bar className="h-[23px] w-[144px] shrink-0 rounded-none" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Navigator — parts spread edge to edge, tick block flush right */}
      <div className="relative z-20 flex h-[53.5px] shrink-0 items-center gap-3 bg-white px-4 max-md:h-auto max-md:flex-col">
        <div className="flex gap-1.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Bar key={i} className="h-6 w-24" />
          ))}
        </div>
        <div className="flex flex-1 gap-1 overflow-hidden">
          {Array.from({ length: 10 }).map((_, i) => (
            <Bar key={i} className="h-[21px] w-[21px] shrink-0 rounded-none" />
          ))}
        </div>
        <Bar className="h-[53.5px] w-[77px] shrink-0 rounded-none" />
      </div>
    </div>
  );
}
