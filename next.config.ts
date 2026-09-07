import type { NextConfig } from "next";

/** ~13MB of authoring JSON, read off disk at runtime by local-loader.ts. */
const CAMBRIDGE_BOOKS = ["./src/data/cambridge/books/**/*"];
/** TTS listening bodies (~3.4MB). Listing uses episodes-index.json; only
 *  drill-open routes read the full catalog via fs. Do not add this to /home. */
// The manifest plus the answer timings beside it. Both are read with `fs`, so
// NFT cannot see either — a missing timings file is silent (review just loses
// its replay buttons), which is exactly why it has to be listed here.
const TTS_EPISODES = [
  "./src/data/tts/episodes.json",
  "./src/data/tts/timings/**",
];
/**
 * Grammar curriculum lesson bodies and the practice sets that follow them, both
 * read off disk (bodies.server.ts / practice.server.ts). Two globs, one const:
 * a lesson that ships without its exercises silently loses its practice gate.
 */
const CURRICULUM_LESSONS = [
  "./src/data/curriculum/lessons/**/*",
  "./src/data/curriculum/exercises/**/*",
];

const nextConfig: NextConfig = {
  // Don't leak framework fingerprint; tiny response-size win.
  poweredByHeader: false,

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
    "/api/drills/**": TTS_EPISODES,
    "/api/cambridge-audio": CAMBRIDGE_BOOKS,
    "/api/admin/cambridge-assets": CAMBRIDGE_BOOKS,
    "/api/speaking/cues": CAMBRIDGE_BOOKS,
    "/api/planner/**": CAMBRIDGE_BOOKS,
    "/grammar": CURRICULUM_LESSONS,
    "/grammar/**": CURRICULUM_LESSONS,
    // The lesson-XP route resolves a curriculum node by reading its body off
    // disk — without this entry every `/curriculum` completion 400s in
    // production while working fine locally.
    "/api/lessons/**": CURRICULUM_LESSONS,
  },

  // Per-page tree-shaking for icon and SDK barrel imports.
  // Cuts ~30-80KB per icon-heavy route and prunes unused Firebase modules.
  experimental: {
    optimizePackageImports: [
      "@phosphor-icons/react",
      "lucide-react",
      "firebase",
      "firebase/app",
      "firebase/auth",
      "firebase/firestore",
      "@tanstack/react-query",
    ],
  },

  // Modern image formats — Next/Image will negotiate via Accept header.
  images: {
    formats: ["image/avif", "image/webp"],
    // Next 16 requires declared quality levels; most images use 75 (default),
    // a few logos use 100. Declaring them silences the build warning and bounds
    // the optimizer's output sizes.
    qualities: [75, 90, 100],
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

  // Baseline security headers on every response. SAMEORIGIN (not DENY) because
  // the Firebase auth helper proxied at /__/auth/* is embedded as a same-origin
  // iframe during Google sign-in (authDomain is the app's own domain, so the
  // helper is served through the /__/auth/* rewrite below).
  //
  // CSP origin inventory (update when adding an external service):
  //  - Firebase Auth/Firestore client SDK → connect-src googleapis hosts
  //  - Google Analytics (components/GoogleAnalytics.tsx) → googletagmanager
  //    script + google-analytics beacons (connect + img fallback)
  //  - Public R2 (*.r2.dev) → BBC audio, Cambridge images, karaoke timings
  //  - Presigned R2 (*.r2.cloudflarestorage.com) → /api/cambridge-audio 302 target
  //  - upload.wikimedia.org / firebasestorage / storage.googleapis → drill images
  //  - lh3.googleusercontent.com → Google avatars; t.me → Telegram avatars
  //    (photoURL minted in /api/auth/telegram/code)
  //  - /__/auth/* (proxied Firebase auth helper) gets a looser scoped policy —
  //    the helper page loads Google's own JS from apis.google.com / gstatic.
  // script-src keeps 'unsafe-inline' for Next's bootstrap inline scripts; a
  // nonce-based strict CSP needs per-request nonces in proxy.ts (future work).
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    // The Firebase auth helper origin — must mirror resolveAuthDomain() in
    // src/lib/firebase/client.ts. In production it equals the page origin, so
    // 'self' would cover it; from localhost it is cross-origin, and the sign-in
    // iframe is blocked unless it is named here. Derived from the env var so the
    // two declarations cannot drift.
    const authOrigin = `https://${(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim() || "www.imora.uz"}`;
    const csp = [
      "default-src 'self'",
      // Dev: react-refresh needs eval; never shipped in production.
      // Google Sign-In (Firebase popup) injects apis.google.com + gstatic.
      `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://apis.google.com https://www.gstatic.com${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://www.gstatic.com https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://*.r2.dev https://upload.wikimedia.org https://firebasestorage.googleapis.com https://storage.googleapis.com https://lh3.googleusercontent.com https://t.me https://*.google-analytics.com https://www.gstatic.com https://*.googleusercontent.com",
      "media-src 'self' blob: https://*.r2.dev https://*.r2.cloudflarestorage.com",
      // Auth: identitytoolkit / securetoken / OAuth + the auth helper host + R2.
      `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://apis.google.com https://accounts.google.com https://*.firebaseapp.com ${authOrigin} https://*.r2.dev https://*.r2.cloudflarestorage.com https://*.google-analytics.com https://www.googletagmanager.com${isDev ? " ws:" : ""}`,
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
      { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), microphone=(self)" },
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
      { source: "/courses", destination: "/courses/all", permanent: false },
      // The grammar path moved off /curriculum. Permanent (308) so the old URL
      // hands its ranking over rather than competing with the new one — it has
      // been in the sitemap, and it is what any existing link points at.
      { source: "/curriculum", destination: "/grammar", permanent: true },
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
