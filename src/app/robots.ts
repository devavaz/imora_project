import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/profile", "/home"],
      },
    ],
    sitemap: "https://get9.uz/sitemap.xml",
  };
}
