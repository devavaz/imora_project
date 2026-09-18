import type { Metadata } from "next";

import {
  shareCardCopy,
  shareCardDescription,
  shareCardOgTitle,
  shareCardTitle,
} from "@/lib/share/card";
import { INVITE_TRIAL_DAYS } from "@/lib/invites/config";
import { PREVIEW_VARIANTS } from "./variants";

/**
 * TEMPORARY design preview for the shared result card. Lives under /pricing so
 * `isPublicPath` lets it through without a session, the same way the other
 * `*-preview` pages here do. Delete once signed off.
 *
 * Every image below is rendered by the **real** card code (`shareCardElement`,
 * through `./card/route.tsx`), not a facsimile. Satori's layout is not CSS's,
 * so an HTML mock-up of the card would look right and prove nothing — the two
 * bugs this page would have caught were a named card that failed to render at
 * all and a hard-edged accent block that read as a broken image.
 *
 * The chat bubble matters as much as the cards. The card is not a page anyone
 * reads; it is a rectangle in a group chat, seen for about a second, and the
 * only honest way to judge it is beside the title and description a chat app
 * actually draws with it.
 */

export const metadata: Metadata = {
  title: "Share card preview",
  robots: { index: false, follow: false },
};

const CARD_SRC = (i: number) => `/pricing/share-preview/card?v=${i}`;

export default function ShareCardPreviewPage() {
  const [hero] = PREVIEW_VARIANTS;

  // `rail-escape` + `w-screen`: the sidebar gutter is for app pages, and a page
  // whose whole point is looking at 1200x630 images should not view them
  // through a third of the window. Same move `/onboarding-preview` and the exam
  // layout make.
  return (
    <main className="min-h-screen bg-background text-foreground px-5 py-12 rail-escape min-[901px]:w-screen">
      <div className="mx-auto w-full max-w-[880px]">
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-primary">Preview</p>
        <h1 className="mt-1 text-[26px] font-black tracking-tight">Shared result card</h1>
        <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-muted-foreground">
          What a learner publishes from the score report, and what a chat app draws when the link
          is pasted. Every image here is rendered by the same code that serves{" "}
          <code className="text-foreground">/s/&lt;token&gt;/opengraph-image</code> — nothing on
          this page is a mock-up.
        </p>

        {/* ── In context, first. The card is never seen on its own. ───────── */}
        <section className="mt-10">
          <h2 className="text-[13px] font-bold">In a chat</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Roughly how Telegram unfurls the link: the image, then the title and description from{" "}
            <code className="text-foreground">generateMetadata</code>.
          </p>

          <div className="mt-4 rounded-2xl bg-[#e8f3fb] p-5 dark:bg-[#17212b]">
            <div className="ml-auto w-full max-w-[380px] rounded-2xl rounded-br-md bg-[#e3fee0] p-2.5 shadow-sm dark:bg-[#2b5278]">
              <p className="px-1 pb-2 text-[13px] leading-snug text-[#0f172a] dark:text-white">
                IELTS natijam — Imora&apos;da mashq qilyapman:
              </p>
              <div className="overflow-hidden rounded-xl border-l-[3px] border-[color:var(--brand-primary)] bg-white/70 dark:bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CARD_SRC(0)}
                  alt="Shared result card preview"
                  width={1200}
                  height={630}
                  className="block w-full"
                />
                <div className="px-3 py-2">
                  <p className="text-[12px] font-bold text-[#0f172a] dark:text-white">
                    {hero.result ? shareCardOgTitle(hero.result) : "Imora"}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#0f172a]/65 dark:text-white/65">
                    {hero.result ? shareCardDescription(hero.result, INVITE_TRIAL_DAYS) : ""}
                  </p>
                  <p className="mt-1 text-[11px] text-[#0f172a]/45 dark:text-white/45">imora.uz</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Every variant. ──────────────────────────────────────────────── */}
        <section className="mt-12">
          <h2 className="text-[13px] font-bold">Every variant</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            What varies: whether there is a name, whether there is a band, and which accent the
            result lands in.
          </p>

          <div className="mt-5 flex flex-col gap-8">
            {PREVIEW_VARIANTS.map((v, i) => {
              const copy = v.result ? shareCardCopy(v.result) : null;
              return (
                <figure key={v.label} className="rounded-2xl border border-border bg-card p-4">
                  <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[13px] font-bold">{v.label}</span>
                    <code className="text-[11px] text-muted-foreground">?v={i}</code>
                  </figcaption>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={CARD_SRC(i)}
                    alt={v.label}
                    width={1200}
                    height={630}
                    className="mt-3 block w-full rounded-lg border border-border"
                  />

                  <p className="mt-3 max-w-[70ch] text-[12.5px] leading-relaxed text-muted-foreground">
                    {v.note}
                  </p>

                  {v.result && copy ? (
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-border pt-3 text-[11.5px]">
                      <dt className="text-muted-foreground">Page title</dt>
                      <dd className="font-mono">{shareCardTitle(v.result)} | Imora</dd>
                      <dt className="text-muted-foreground">og:title</dt>
                      <dd className="font-mono">{shareCardOgTitle(v.result)}</dd>
                      <dt className="text-muted-foreground">og:description</dt>
                      <dd className="font-mono">
                        {shareCardDescription(v.result, INVITE_TRIAL_DAYS)}
                      </dd>
                      <dt className="text-muted-foreground">Hero</dt>
                      <dd className="font-mono">
                        {copy.hero} · {copy.heroLabel}
                      </dd>
                    </dl>
                  ) : null}
                </figure>
              );
            })}
          </div>
        </section>

        <section className="mt-12 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-[13px] font-bold">The page the card opens</h2>
          <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-muted-foreground">
            Tapping the card lands on <code className="text-foreground">/s/&lt;token&gt;</code> —
            the result again at size, then one button carrying the sharer&apos;s own{" "}
            <code className="text-foreground">?invite=</code> code. No navbar and no footer:
            everything that is not the result or the button is a way to leave. Open a real card to
            see it; this page has no token to link to, because a token only exists once a learner
            has published one.
          </p>
        </section>
      </div>
    </main>
  );
}
