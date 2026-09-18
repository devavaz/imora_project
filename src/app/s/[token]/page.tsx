import type { Metadata } from "next";

import { getSharedResult, countShareView } from "@/lib/share/server";
import {
  shareAccentFor,
  shareCardCopy,
  shareCardDescription,
  shareCardOgTitle,
  shareCardTitle,
} from "@/lib/share/card";
import { INVITE_PARAM, INVITE_TRIAL_DAYS } from "@/lib/invites/config";
import { ShareCta, ShareViewTracker } from "./share-client";

/**
 * Where a shared card lands.
 *
 * The visitor is a stranger who tapped a picture in a group chat, and they
 * arrive with exactly one question — *what is this?* — and about three
 * seconds of patience. So the page is the card again, at size, and then one
 * offer. It is not the marketing site: no navbar, no feature grid, no
 * footer full of links. Everything that is not the result or the button is
 * a way to leave.
 *
 * **The offer is the invite, not a signup form.** The code is frozen into the
 * card at creation, so the button carries `?invite=<code>` to the landing page
 * and `InviteCapture` parks it in sessionStorage until they sign in. That
 * means the friend who shared gets credited even though the visitor will not
 * create an account for another two taps — and the visitor gets the trial
 * days that make the first tap worth making.
 *
 * **A dead link is still a landing page.** A revoked card, or a token somebody
 * retyped wrong, does not `notFound()`. The visitor came from a link a friend
 * sent; handing them the app's generic 404 — with its quick-links to Drills and
 * Mock Tests — spends the one arrival on a page that explains nothing and asks
 * for nothing. They get a plain statement that the result is no longer shared
 * and the same invitation instead. (It is also the only honest option here:
 * every `force-dynamic` page in this app that calls `notFound()` answers 200
 * anyway — `/job` and `/vocabulary` both do — because the status is committed
 * before the streamed render reaches the throw. Only the statically generated
 * routes, `/news/<id>` among them, return a real 404.)
 *
 * **`noindex`.** These pages carry a learner's first name and their score at a
 * public URL. That is fine as a link somebody chose to send; it is not fine as
 * a Google result their classmates can search for. `follow` stays on so the
 * link out to the app still passes, and `noindex` does not stop Telegram or
 * WhatsApp reading the OG tags — those crawlers do not consult robots rules
 * for link previews.
 */

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const result = await getSharedResult(token);

  if (!result) {
    return {
      title: "Imora — IELTS practice",
      robots: { index: false, follow: true },
    };
  }

  // Two titles on purpose: the page title goes through the root layout's
  // "%s | Imora" template, the OG title stands alone in a chat preview.
  const title = shareCardTitle(result);
  const description = shareCardDescription(result, INVITE_TRIAL_DAYS);

  return {
    title,
    description,
    robots: { index: false, follow: true },
    openGraph: {
      title: shareCardOgTitle(result),
      description,
      type: "website",
      // The image itself comes from `opengraph-image.tsx` in this folder —
      // Next wires the tags, including the absolute URL, which is the part
      // hand-written OG tags get wrong.
    },
    twitter: { card: "summary_large_image", title: shareCardOgTitle(result), description },
  };
}

/** Accent tokens → the app's own CSS variables. Same token as the OG image. */
const ACCENT_CLASS = {
  high: "text-[color:var(--brand-primary)]",
  good: "text-sky-500",
  fair: "text-amber-500",
  base: "text-muted-foreground",
} as const;

const ACCENT_RULE = {
  high: "bg-[color:var(--brand-primary)]",
  good: "bg-sky-500",
  fair: "bg-amber-500",
  base: "bg-border",
} as const;

export default async function SharedResultPage({ params }: Props) {
  const { token } = await params;
  const result = await getSharedResult(token);
  if (!result) return <GoneCard />;

  // Not awaited: the visitor's first paint does not wait on a vanity counter.
  void countShareView(token);

  const copy = shareCardCopy(result);
  const accent = shareAccentFor(result);
  const joinHref = `/?${INVITE_PARAM}=${encodeURIComponent(result.inviteCode)}`;

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-5 py-12">
      <ShareViewTracker module={result.module} band={result.band} />

      <div className="w-full max-w-[420px]">
        <div className="flex items-center gap-2.5">
          <div className={`h-5 w-5 rounded-md ${ACCENT_RULE[accent]}`} />
          <span className="text-[15px] font-black tracking-tight">Imora</span>
          <span className="text-[13px] text-muted-foreground">IELTS practice</span>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-card p-7">
          {copy.who ? (
            <p className="text-[15px] text-muted-foreground">{copy.who} scored</p>
          ) : null}
          <div className="mt-1 flex items-baseline gap-3">
            <span
              className={`text-[76px] leading-none font-black tracking-tighter tabular-nums ${ACCENT_CLASS[accent]}`}
            >
              {copy.hero}
            </span>
            <span className="text-[19px] font-bold text-muted-foreground">{copy.heroLabel}</span>
          </div>
          <p className="mt-4 text-[14px] leading-relaxed text-foreground">{copy.sub}</p>
        </div>

        <div className="mt-8">
          <h1 className="text-[22px] font-black tracking-tight leading-snug">
            Practise the same papers.
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            Real Cambridge listening and reading tests, scored the moment you finish, with the
            answer sheet marked question by question. This link gives you {INVITE_TRIAL_DAYS} days
            of Pro free.
          </p>

          <ShareCta
            href={joinHref}
            label={`Start free — ${INVITE_TRIAL_DAYS} days of Pro`}
            module={result.module}
          />

          <p className="mt-3 text-center text-[12px] text-muted-foreground">
            No card needed. Estimated bands are a raw-score conversion, not an official IELTS
            result.
          </p>
        </div>
      </div>
    </main>
  );
}

/**
 * The card this link used to point at is gone — revoked by its owner, or a
 * token that never existed.
 *
 * Same frame, same one button, no result. It carries no invite code, because
 * there is no card to read one off and a code invented here would credit
 * nobody; the visitor still lands on the app rather than on a dead end.
 */
function GoneCard() {
  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-5 py-12">
      <div className="w-full max-w-[420px]">
        <div className="flex items-center gap-2.5">
          <div className="h-5 w-5 rounded-md bg-border" />
          <span className="text-[15px] font-black tracking-tight">Imora</span>
          <span className="text-[13px] text-muted-foreground">IELTS practice</span>
        </div>

        <h1 className="mt-8 text-[22px] font-black tracking-tight leading-snug">
          This result is no longer shared.
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
          The link has been removed by the person who sent it. You can still practise here — real
          Cambridge listening and reading papers, scored the moment you finish.
        </p>

        <ShareCta href="/" label="Open Imora" module="unknown" />
      </div>
    </main>
  );
}
