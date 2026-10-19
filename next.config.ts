import type { NextConfig } from "next";

/** ~13MB of authoring JSON, read off disk at runtime by local-loader.ts. */
const CAMBRIDGE_BOOKS = ["./src/data/cambridge/books/**/*"];
/**
 * The answer timings for listening review. Read with `fs`
 * (`align-answers.ts` writes them, `POST /api/drills/submit` reads them), so
 * NFT cannot see them and a missing file is silent — review simply loses its
 * replay buttons. That is exactly why this entry exists.
 *
 * The episode bodies used to be listed here too, as one 3.4MB
 * `src/data/tts/episodes.json`. They are now `content/tts/episodes/<id>.json`,
 * opened one at a time by `src/lib/content/tts.ts` with a static `import()`,
 * which Next traces into whichever function needs it on its own
 * (`content/README.md` rule 5). Nothing to list, nothing to forget.
 */
const TTS_TIMINGS = ["./src/data/tts/timings/**"];
/**
 * Read at runtime by nothing. `src/` imports nothing from `scripts/`, `video/`
 * is gitignored render output. Do not globally exclude `*.md`: Next's file
 * tracing also drops lesson `.mdx` bodies under that pattern.
 */
const NEVER_AT_RUNTIME = [
  "./scripts/**/*",
  "./video/**/*",
  "./**/*.test.ts",
  "./**/*.test.tsx",
  "./**/*.test.mjs",
  // Gitignored OCR/authoring scratch. Already in .vercelignore, so this only
  // keeps local trace measurements honest — but it costs nothing and the two
  // lists drifting is how a 10MB directory gets into a function unnoticed.
  "./tmp/**/*",
  "./.tmp*/**/*",
  "./*.tsbuildinfo",
];

/**
 * Every authored corpus except the Cambridge books, as raw source. Excluded
 * from the routes that read the books: whatever they import statically is
 * already compiled into their chunks, and they read none of these with `fs`.
 */
const OTHER_CORPORA = [
  "./src/data/kasb/**/*",
  "./src/data/bbc/**/*",
  "./src/data/tts/**/*",
  "./src/data/courses/**/*",
  "./src/data/admission/**/*",
  "./src/data/drills/**/*",
  "./src/data/drill-maps/**/*",
  "./src/data/drill-diagrams/**/*",
  "./src/data/voa/**/*",
  "./src/data/librivox/**/*",
  "./content/**/*",
];

/**
 * The Varaq Writing book's narration lives on R2 (`scripts/varaq/pull.mjs`).
 * The player asks this origin for `audio/<lang>/<clip>.mp3` relative to the
 * lesson, so the redirect below sends those requests on — at the edge, with no
 * function invoked. Same public domain as every other R2-served asset; the
 * literal is the fallback `src/lib/og.ts` already uses.
 */
const R2_PUBLIC = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "https://pub-8ded9935e6554ec6883dd8184b1e8e0f.r2.dev"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Don't leak framework fingerprint; tiny response-size win.
  poweredByHeader: false,

  // Dev only: lets a `cloudflared tunnel --url` share link load the dev
  // server's scripts. Without it Next blocks them cross-origin and the page
  // renders but never hydrates — no scroll state, no buttons.
  allowedDevOrigins: ["*.trycloudflare.com"],

  // Neon HTTP/websocket driver must stay external — bundling it breaks TLS.
  serverExternalPackages: ["@neondatabase/serverless"],

  // Karaoke timings live on R2 (`bbc/timings/<id>.json`) and are fetched at
  // request time — do not bundle src/data/bbc/timings into the serverless
  // function (see src/data/bbc/timings-server.ts).

  // Cambridge books are read at runtime via fs (local-loader.ts), not static
  // imports — NFT cannot see them. Without this include, Vercel functions fall
  // back to full Firestore catalog scans (~200 test docs) on every cold path.
  //
  // Scoped per route rather than globally: the books are ~13MB, and a `/*` key
  // copied them into EVERY function — /api/auth/session included. Only these
  // routes read local test JSON (getCambridgeTest / getCambridgeCatalog /
  // getCambridgeBookIndex). Home, drill hubs, lessons, grade, and AI import
  // slimmer Pro modules and must not be listed here. Missing an entry is not
  // a breakage, just a silent fall back to the Firestore path for that route.
  outputFileTracingIncludes: {
    "/tests": CAMBRIDGE_BOOKS,
    "/tests/**": CAMBRIDGE_BOOKS,
    "/api/exams/**": CAMBRIDGE_BOOKS,
    "/api/drills/**": TTS_TIMINGS,
    "/api/cambridge-audio": CAMBRIDGE_BOOKS,
    "/api/admin/cambridge-assets": CAMBRIDGE_BOOKS,
    "/api/speaking/cues": CAMBRIDGE_BOOKS,
    // The planner reads the book index for its catalog.
    "/api/planner/**": CAMBRIDGE_BOOKS,
    // The Varaq Writing book: lesson HTML, the player's JS/CSS and the
    // timings are read with `fs` by the route under this prefix
    // (src/lib/content/varaq.ts). ~2MB of pages and chunks; the audio is on R2.
    "/courses/ielts-writing/**": ["./content/varaq/**/*"],
  },

  /**
   * The counterweight to the includes above.
   *
   * Every loader that reads content off disk builds its path from
   * `process.cwd()` (local-loader.ts, bodies.server.ts, practice.server.ts,
   * timings-server.ts). NFT cannot resolve that, so rather than trace nothing
   * it traces *everything* under the project root. Measured on the build
   * before this block: `/tests` carried 8,380 files and 121MB — CLAUDE.md,
   * 1,553 markdown files, 122 `.test.ts` files, all 23.7MB of
   * `scripts/kasb/briefs` and every corpus in `src/data`, to serve a page that
   * reads the Cambridge books and nothing else. Eleven routes shipped that.
   *
   * The bug it hides is the one that matters here: the bundle grew with every
   * file added anywhere in the repo, including research dossiers no route
   * reads, against Vercel's 250MB-per-function ceiling.
   *
   * Two rules decide what is safe to cut:
   *
   *  - Nothing under `scripts/`, `video/`, or a test file is read at runtime.
   *    `src/` imports nothing from `scripts/` (the visual rules are imported
   *    by get9admin, not by this app). A global `*.md` exclusion also removes
   *    lesson `.mdx` files from tracing, so markdown is left to route scoping.
   *  - A statically imported JSON file is compiled *into* the route's chunk, so
   *    the copy under `src/data/**` is dead weight in the function. Only paths a
   *    route reads with `fs` have to survive — which is why the corpus excludes
   *    are scoped per route and always leave that route's own `fs` root alone.
   *
   * `postbuild` is the guard. `check-tracing.mjs` fails the build if an exclude
   * ever cuts a directory a route really reads with `fs`, so this list cannot
   * quietly reintroduce the silent-404 class it was written against.
   */
  outputFileTracingExcludes: {
    "/*": NEVER_AT_RUNTIME,
    "/**": NEVER_AT_RUNTIME,
    // Cambridge readers: the books are the only corpus they open.
    "/tests": OTHER_CORPORA,
    "/tests/**": OTHER_CORPORA,
    "/api/exams/**": OTHER_CORPORA,
    "/api/cambridge-audio": OTHER_CORPORA,
    "/api/admin/cambridge-assets": OTHER_CORPORA,
    "/api/speaking/cues": OTHER_CORPORA,
    "/api/planner/**": OTHER_CORPORA,
    // Drill routes read the TTS manifest and answer timings, so `src/data/tts`
    // is the one corpus kept here; everything else is the same dead weight.
    "/api/drills/**": OTHER_CORPORA.filter((g) => !g.startsWith("./src/data/tts/")),
  },

  // Per-page tree-shaking for icon and SDK barrel imports.
  // Cuts ~30-80KB per icon-heavy route and prunes unused Firebase modules.
  experimental: {
    optimizePackageImports: [
      "@phosphor-icons/react",
      "firebase",
      "firebase/app",
      "firebase/auth",
      "firebase/firestore",
      "@tanstack/react-query",
    ],
  },

  images: {
    // WebP only. AVIF is ~20% smaller but far slower to encode, and each extra
    // format is another billed transformation of every image.
    formats: ["image/webp"],
    // Next 16 requires declared quality levels; most images use 75 (default),
    // a few logos use 100. Declaring them silences the build warning and bounds
    // the optimizer's output sizes.
    qualities: [75, 90, 100],
    // Keep each resized image a week (the default is 4 hours) so Vercel
    // transforms it about once instead of again every few hours — every image
    // here is content that rarely changes. There is no way to purge this
    // cache early, so a picture replaced at the *same* URL can show the old
    // version for up to a week; upload a replacement under a new key.
    minimumCacheTTL: 7 * 24 * 60 * 60,
    // Cambridge map/task images are served from the public Cloudflare R2 domain
    // (NEXT_PUBLIC_R2_PUBLIC_URL). Allow next/image to optimize them.
    // Wikimedia Commons hosts the public-domain/CC diagrams used by AI-generated
    // diagram_labeling reading drills (group.imageUrl).
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.dev" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      // Admin map/diagram overrides uploaded via /api/admin/cambridge-assets
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
    ],
    // Many Wikimedia Commons diagrams are SVG; next/image refuses to optimize
    // SVG unless explicitly allowed. The host allowlist above keeps this scoped
    // to trusted Wikimedia content; the CSP + attachment disposition neutralize
    // any embedded scripts if the image is opened directly.
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Browser source maps in prod ship megabytes of map files. We don't need them.
  productionBrowserSourceMaps: false,

  // No persistent webpack cache on Vercel. Tailwind's CSS came out of a
  // restored cache stale: the build after the landing's paper-plane commit
  // shipped the new markup with the previous stylesheet, so every `.flight-*`
  // rule and the notes' arbitrary classes were missing in production while a
  // clean local build had them. A slower build is cheaper than a page that
  // silently loses its styles.
  webpack: (config) => {
    if (process.env.VERCEL) config.cache = false;
    return config;
  },

  // Baseline security headers on every response. SAMEORIGIN (not DENY) because
  // the Firebase auth helper proxied at /__/auth/* is embedded as a same-origin
  // iframe during Google sign-in (authDomain is the app's own domain, so the
  // helper is served through the /__/auth/* rewrite below).
  //
  // CSP origin inventory (update when adding an external service):
  //  - Firebase Auth/Firestore client SDK → connect-src googleapis hosts
  //  - Google Analytics (components/GoogleAnalytics.tsx) → googletagmanager
  //    script + google-analytics beacons (connect + img fallback)
  //  - Vercel Speed Insights → same-origin /_vercel/speed-insights/*, so
  //    'self' already covers both the script and its beacon
  //  - Public R2 (*.r2.dev) → BBC audio, Cambridge images, karaoke timings
  //  - Presigned R2 (*.r2.cloudflarestorage.com) → /api/cambridge-audio 302 target
  //  - upload.wikimedia.org / firebasestorage / storage.googleapis → drill images
  //  - lh3.googleusercontent.com → Google avatars; t.me → Telegram avatars
  //    (photoURL minted in /api/auth/telegram/code)
  //    The browser holds this socket itself (Vercel cannot), so it is the one
  //    external origin the *page* talks to rather than the server. Ephemeral
  //    token only; the API key never leaves the server.
  //    See src/lib/speaking/live/client.ts.
  //  - /__/auth/* (proxied Firebase auth helper) gets a looser scoped policy —
  //    the helper page loads Google's own JS from apis.google.com / gstatic.
  // script-src keeps 'unsafe-inline' for Next's bootstrap inline scripts; a
  // nonce-based strict CSP needs per-request nonces in proxy.ts (future work).
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    // The Firebase auth helper origin — must mirror resolveAuthDomain() in
    // src/lib/firebase/auth-domain.ts. In production that is now the page's own
    // host, which 'self' already covers; from localhost it is the Firebase
    // Hosting helper, cross-origin, and the sign-in iframe is blocked unless it
    // is named here. The fallback is that dev host, not a production one: this
    // said `www.imora.uz` while www had no deployment, naming a dead origin in
    // every response.
    const authOrigin = `https://${(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim() || "ielts-fc87f.firebaseapp.com"}`;
    // PostHog (src/lib/analytics): events go to the ingest host, and posthog-js
    // lazy-loads its recorder/surveys bundles from the matching assets host
    // (us.i → us-assets.i, eu.i → eu-assets.i). Must mirror POSTHOG_HOST in
    // src/lib/analytics/events.ts — with the key set and this missing, the
    // browser blocked every event and the funnel read as a product nobody used.
    const posthogHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com").trim().replace(/\/+$/, "");
    const posthogAssets = posthogHost.replace(/\/\/([a-z]+)\.i\.posthog\.com$/, "//$1-assets.i.posthog.com");
    const csp = [
      "default-src 'self'",
      // Dev: react-refresh needs eval; never shipped in production.
      // Google Sign-In (Firebase popup) injects apis.google.com + gstatic.
      `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://apis.google.com https://www.gstatic.com ${posthogHost} ${posthogAssets}${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://www.gstatic.com https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://*.r2.dev https://upload.wikimedia.org https://firebasestorage.googleapis.com https://storage.googleapis.com https://lh3.googleusercontent.com https://t.me https://*.google-analytics.com https://www.gstatic.com https://*.googleusercontent.com",
      "media-src 'self' blob: https://*.r2.dev https://*.r2.cloudflarestorage.com",
      // Auth: identitytoolkit / securetoken / OAuth + the auth helper host + R2.
      `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://apis.google.com https://accounts.google.com https://*.firebaseapp.com ${authOrigin} https://*.r2.dev https://*.r2.cloudflarestorage.com https://*.google-analytics.com https://www.googletagmanager.com ${posthogHost} ${posthogAssets}${isDev ? " ws:" : ""}`,
      "font-src 'self' data: https://fonts.gstatic.com https://www.gstatic.com",
      "worker-src 'self' blob:",
      // Firebase Google sign-in: auth helper iframe + Google accounts.
      `frame-src 'self' https://accounts.google.com https://apis.google.com https://content.googleapis.com https://*.firebaseapp.com ${authOrigin}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join("; ");
    // Firebase's proxied auth helper pages run Google-authored JS. Measured on
    // `next start`: responses proxied through the external rewrite get NO
    // configured headers, so the site CSP cannot break sign-in today. This
    // scoped policy is defense-in-depth in case Next ever starts attaching
    // headers to proxied responses — it must stay looser than the site CSP.
    // (Later entries override same-named headers from earlier matches.)
    // The helper POSTs to accounts.google.com. Without form-action it
    // inherits default-src 'self' and Google sign-in never leaves the popup.
    const authHelperCsp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://www.google.com https://accounts.google.com${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://www.gstatic.com https://lh3.googleusercontent.com https://www.google.com",
      "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://accounts.google.com https://www.google.com https://apis.google.com",
      "frame-src 'self' https://accounts.google.com https://apis.google.com https://content.googleapis.com https://www.google.com",
      "form-action 'self' https://accounts.google.com https://www.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
    ].join("; ");
    const baseHeaders = [
      // Only meaningful over HTTPS in production; harmless in dev.
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), geolocation=(), payment=(), microphone=(self)" },
      // Firebase Google popup auth needs to observe window.closed on the opener.
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    ];
    return [
      {
        source: "/:path*",
        headers: [...baseHeaders, { key: "Content-Security-Policy", value: csp }],
      },
      {
        source: "/__/auth/:path*",
        headers: [{ key: "Content-Security-Policy", value: authHelperCsp }],
      },
    ];
  },

  // Courses opens on the "All" view by default.
  async redirects() {
    return [
      { source: "/courses", destination: "/courses/ielts", permanent: false },
      // The refund-policy page was retired with the terms rewrite, but the URL
      // shipped in the sitemap and sits in payment-provider records and old
      // receipts — those links must land on the legal text, not a 404.
      { source: "/refund-policy", destination: "/terms", permanent: true },
      // The category hub is gone — rooms are switched from the rail's Lessons
      // flyout, and a page whose only content was four links to those same four
      // rooms was a stop on the way to the shelf. Its URL keeps resolving
      // because it shipped in the sitemap and in the nav's prefetch list.
      { source: "/courses/all", destination: "/courses/ielts", permanent: false },
      // The Varaq Writing book (src/lib/content/varaq.ts): the rail row opens
      // Varaq's own cover-and-contents page, served as `index.html` so that
      // its relative links (`ch01/`) resolve under /courses/ielts-writing/.
      // A lesson's back link lands on the same URL with its `#chNN` kept.
      {
        source: "/courses/ielts-writing",
        destination: "/courses/ielts-writing/index.html",
        permanent: false,
      },
      // A lesson's "next" button goes to `../ch02/`, a directory URL; Next
      // strips the slash and this sends it on to the lesson page itself, so
      // the lessons' relative paths keep resolving under …/chNN/.
      {
        source: "/courses/ielts-writing/:ch(ch\\d{2})",
        destination: "/courses/ielts-writing/:ch/index.html",
        permanent: false,
      },
      // …and its narration clips are on R2, not in the repo (see R2_PUBLIC).
      {
        source: "/courses/ielts-writing/:ch(ch\\d{2})/audio/:lang([a-z]{2})/:clip([A-Za-z0-9_-]+\\.mp3)",
        destination: `${R2_PUBLIC}/varaq/ielts-writing/:ch/audio/:lang/:clip`,
        permanent: false,
      },
      // The grammar course (/curriculum, then /grammar, and The Road at
      // /general/grammar) was retired for the Roadmap. Permanent, so every
      // lesson URL that was in the sitemap hands its ranking to the page that
      // replaced it rather than 404ing.
      // Speaking drills were retired; the Examiner room is the one speaking
      // practice page left, and it moved to the top level.
      // The Examiner room lives inside the daily Challenge now, as its Speaking
      // step (the Speaking room). Not permanent: where speaking practice
      // opens may move again, and a cached 308 would outlive that.
      { source: "/examiner-room", destination: "/roadmap?open=speaking", permanent: false },
      { source: "/drills/speaking", destination: "/roadmap?open=speaking", permanent: false },
      { source: "/drills/speaking/:path*", destination: "/roadmap?open=speaking", permanent: false },
      { source: "/curriculum", destination: "/roadmap", permanent: true },
      { source: "/grammar", destination: "/roadmap", permanent: true },
      { source: "/grammar/:path*", destination: "/roadmap", permanent: true },
      { source: "/general/grammar", destination: "/roadmap", permanent: true },
      // The career map moved off /kasb. Permanent, and the wildcard matters
      // because every field and every one of the
      // ~890 job pages was in the sitemap under the old prefix, so the whole
      // subtree has ranking to hand over, not just the hub. Everything behind
      // the route still says `kasb` on purpose — `src/data/kasb/**`,
      // `src/lib/kasb/**`, `/api/kasb/*`, the `imora.kasb.*` storage keys and
      // the `kasb:*` scripts. The URL is a name; the key is a record.
      { source: "/kasb", destination: "/job", permanent: true },
      { source: "/kasb/:path*", destination: "/job/:path*", permanent: true },
      // Attempts are the whole of /progress, so the extra segment was a hub
      // with one child. Permanent — the sidebar's "My Progress" pointed here,
      // so the URL is in readers' history and their open tabs.
      { source: "/progress/attempts", destination: "/progress", permanent: true },
      // The admission plan page is gone — a lesson's steps are ticked in the
      // lesson itself now. Permanent, because Telegram nudges already sitting
      // in readers' chats link here, and a 404 there is the last thing a
      // reminder should hand them.
      { source: "/admission/plan", destination: "/admission", permanent: true },
      // The Writing hub's Skills tab is gone — folded into Task 1/Task 2 (see
      // src/data/drills/productive/kinds.ts). Old links land on the tab or
      // type page closest to what they trained, permanently.
      {
        source: "/drills/writing",
        has: [{ type: "query", key: "tab", value: "skills" }],
        destination: "/drills/writing?tab=task-2",
        permanent: true,
      },
      { source: "/drills/writing/thesis", destination: "/drills/writing?tab=task-2", permanent: true },
      { source: "/drills/writing/error-hunt", destination: "/drills/writing?tab=task-2", permanent: true },
      { source: "/drills/writing/chart-overview", destination: "/drills/writing?tab=task-1", permanent: true },
      // paraphrase, cohesion and examiner-eye are now type-tied rounds inside
      // each Task 2 type's own session (see TASK2_COHESION / TASK2_EXAMINER
      // in task-content.ts); sprint closes that same session. None has a
      // standalone page any more.
      { source: "/drills/writing/paraphrase", destination: "/drills/writing?tab=task-2", permanent: true },
      { source: "/drills/writing/cohesion", destination: "/drills/writing?tab=task-2", permanent: true },
      { source: "/drills/writing/examiner-eye", destination: "/drills/writing?tab=task-2", permanent: true },
      { source: "/drills/writing/sprint", destination: "/drills/writing?tab=task-2", permanent: true },
    ];
  },

  // Proxy Firebase Auth handler to the custom domain so the Google Sign-in
  // popup displays the app's domain instead of firebaseapp.com.
  async rewrites() {
    return [
      {
        source: "/healthz",
        destination: "/api/health",
      },
      {
        source: "/__/auth/:path*",
        destination: "https://ielts-fc87f.firebaseapp.com/__/auth/:path*",
      },
    ];
  },
};

export default nextConfig;
