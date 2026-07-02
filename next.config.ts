import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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

  // Courses opens on the "All" view by default.
  async redirects() {
    return [{ source: "/courses", destination: "/courses/all", permanent: false }];
  },

  // Proxy Firebase Auth handler to the custom domain so the Google Sign-in
  // popup displays the app's domain instead of firebaseapp.com.
  async rewrites() {
    return [
      {
        source: "/__/auth/:path*",
        destination: "https://ielts-fc87f.firebaseapp.com/__/auth/:path*",
      },
    ];
  },
};

export default nextConfig;
