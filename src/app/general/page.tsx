import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ROOMS } from "./rooms";

export const metadata: Metadata = {
  title: "General English — Imora",
  description:
    "Everyday English on Imora: lessons, grammar, words, speaking, listening and writing — no exam attached.",
};

export default function GeneralEnglishPage() {
  const live = ROOMS.filter((r) => r.live);
  const soon = ROOMS.filter((r) => !r.live);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <PageHeader
          title="General English"
          description="Six rooms, one part of the language each. No band score attached."
        />

        {live.length > 0 && (
          <section>
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Open now
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {live.map((room) => (
                <RoomCard key={room.slug} room={room} />
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              {live.length > 0 ? "Coming next" : "The rooms"}
            </h2>
            <span className="tag">{soon.length} in build</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {soon.map((room) => (
              <RoomCard key={room.slug} room={room} soon />
            ))}
          </div>
        </section>
      </PageShell>
    </div>
  );
}

function RoomCard({ room, soon = false }: { room: (typeof ROOMS)[number]; soon?: boolean }) {
  const Icon = room.icon;
  return (
    <Link
      href={`/general/${room.slug}`}
      className="pane pane-interactive group flex flex-col p-5 max-md:p-4"
    >
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg bg-surface ${room.tint}`}>
          <Icon size={18} weight="duotone" />
        </span>
        {soon && <span className="tag ml-auto uppercase tracking-wide">Soon</span>}
      </div>
      <h3 className="mt-3 flex items-center gap-1.5 text-sm font-bold text-foreground">
        {room.title}
        <ArrowRight
          size={12}
          weight="bold"
          className="text-muted transition-transform group-hover:translate-x-0.5"
        />
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{room.blurb}</p>
    </Link>
  );
}
