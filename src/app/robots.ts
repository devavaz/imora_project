import type { MetadataRoute } from "next";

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
          "/progress/",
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
    sitemap: "https://imora.uz/sitemap.xml",
  };
}
