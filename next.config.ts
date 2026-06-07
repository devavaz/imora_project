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
  },

  // Browser source maps in prod ship megabytes of map files. We don't need them.
  productionBrowserSourceMaps: false,

  // Courses opens on the "All" view by default.
  async redirects() {
    return [{ source: "/courses", destination: "/courses/all", permanent: false }];
  },
};

export default nextConfig;
