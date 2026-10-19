import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/seo";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/healthz",
          "/profile",
          "/home",
          "/admin",
          "/onboarding-preview",
          "/progress",
          "/planner",
          "/ai",
          "/login",
          "/pricing/",
          "/voa",
          "/librivox",
          "/ielts",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
