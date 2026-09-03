/**
 * Product news — the changelog the app shows its own learners.
 *
 * **This file is the publish button.** Add an entry at the top, deploy, and it
 * is live on `/news` with an unread dot on the sidebar rail. There is no admin
 * screen and no Firestore collection behind it on purpose: news is written by
 * the team, not by a user, so a TS file that ships with the build is both the
 * cheapest surface to author and the only one that can never render a half-
 * written draft to production.
 *
 * Rules for an entry:
 *
 * - `id` is permanent. It anchors the post (`/news#vocabulary-games`) and it is
 *   what a reader's "already seen" list stores, so renaming one re-notifies
 *   everybody who had already read it.
 * - `date` is the publish day as `YYYY-MM-DD`, no time and no timezone. It is
 *   compared and formatted as a plain calendar day (see `src/lib/news.ts`) —
 *   an instant here would shift the date across timezones.
 * - Newest first. `news.test.ts` fails on an out-of-order list or a duplicate
 *   id rather than letting the feed quietly show August above September.
 * - `body` is plain text; a blank line starts a new paragraph. No markdown —
 *   the feed renders paragraphs, and a link belongs in `href` where it becomes
 *   a real button into the app.
 *
 * Keep entries short. This is a notification, not a blog: one thing that
 * changed, one sentence on why a learner should care, one link to it.
 */

/** What kind of change this is. Drives the chip on the card. */
export type NewsCategory = "feature" | "content" | "improvement" | "fix";

/**
 * One screen in a post's device gallery.
 *
 * `src` is the point of the type: until a real capture exists the mockup draws
 * a placeholder skeleton, and dropping a PNG into `/public` and naming it here
 * is the whole swap. A gallery of five empty frames is a promise the copy has
 * to keep, so keep the label and caption honest about what the screen does —
 * they are read as a spec by whoever builds it.
 */
export type NewsScreen = {
  /** Screen name, shown under the phone. */
  label: string;
  /** One line on what it does. */
  caption: string;
  /** Path under /public once a real screenshot lands. Placeholder until then. */
  src?: string;
};

export type NewsPost = {
  /** Permanent slug. Used as the anchor and as the read-state key. */
  id: string;
  /** Publish day, `YYYY-MM-DD`. */
  date: string;
  category: NewsCategory;
  title: string;
  /** Plain text. A blank line starts a new paragraph. */
  body: string;
  /**
   * Longer text for the post's own page at `/news/<id>`. The feed always shows
   * `body`; set this when the announcement needs more room than a card. Same
   * plain-text rules.
   */
  detail?: string;
  /** Phone mockups shown on `/news/<id>`. */
  screens?: NewsScreen[];
  /** Optional in-app destination, e.g. "/vocabulary". */
  href?: string;
  /** Button text for `href`. Defaults to "Open". */
  hrefLabel?: string;
};

/**
 * Newest first.
 *
 * The entries below describe surfaces that are already live; edit the copy to
 * taste — they are the seed of the feed, not a fixed history.
 */
export const NEWS: NewsPost[] = [
  {
    id: "imora-mobile",
    date: "2026-09-01",
    category: "feature",
    title: "Imora is coming to iPhone",
    body:
      "The phone app is in build. Same account, same streak, same words — the practice you do on the train counts on the web, and the other way round.",
    detail:
      "Imora on the phone is not the website in a wrapper. The web is the exam hall: full papers, the timer, the desk. The phone is the gym you go to daily — a deck of words on the bus, one drill in a queue, a lesson before bed.\n\nOne account holds both. Your streak, your XP and your vocabulary schedule are the account's, not the device's, so a review done on the phone is a review the web already knows about the moment you open it.\n\nThe screens below are placeholders while the build is in flight — the real captures replace them here as each one lands. Nothing to install yet; this post is where the TestFlight link will appear.",
    screens: [
      { label: "Today", caption: "The day's plan and your streak, first thing." },
      { label: "Vocabulary", caption: "Your deck, scheduled — five minutes is a full session." },
      { label: "Drills", caption: "One question type at a time, sized for a queue." },
      { label: "Podcast", caption: "Authentic audio with the transcript in step." },
      { label: "Progress", caption: "Band trend, accuracy by skill, what to fix next." },
    ],
  },
  {
    id: "grammar-path",
    date: "2026-08-25",
    category: "feature",
    title: "Grammar is now a path, not a page",
    body:
      "Grammar runs as a spine of short nodes you work through in order. Each one ends in an exercise set rather than a summary, so a rule is finished when you can use it — not when you have read it.\n\nYour place on the path is saved to your account, so you can pick it up on any device.",
    href: "/grammar",
    hrefLabel: "Open Grammar",
  },
  {
    id: "vocabulary-games",
    date: "2026-08-18",
    category: "feature",
    title: "Five ways to drill vocabulary",
    body:
      "The vocabulary room has five practice games — Match, Collocations, Speed Round, True or False and Memory. They all draw from the deck you are actually studying, so a round rehearses the words your review session is teaching instead of a thousand strangers.",
    href: "/vocabulary",
    hrefLabel: "Open Vocabulary",
  },
  {
    id: "podcast-room",
    date: "2026-08-04",
    category: "content",
    title: "Podcast Room: authentic BBC listening",
    body:
      "6 Minute English, news, workplace English and everyday conversations — each episode with its transcript and the vocabulary worth keeping. Real speech at real speed, which is the gap most Listening scores fall into.",
    href: "/podcast",
    hrefLabel: "Open Podcast Room",
  },
  {
    id: "admission-room",
    date: "2026-07-21",
    category: "feature",
    title: "Admission: what the band score is for",
    body:
      "A band is a means to an offer letter. The Admission room tracks the universities you are aiming at, what each one asks for, and what you still owe them.",
    href: "/admission",
    hrefLabel: "Open Admission",
  },
];

/** One post by id, or `undefined`. Used by `/news/<id>`. */
export function getNewsPost(id: string): NewsPost | undefined {
  return NEWS.find((post) => post.id === id);
}
