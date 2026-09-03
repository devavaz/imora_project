import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Imora — Master English by Doing",
    short_name: "Imora",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#6db802",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    categories: ["education"],
    lang: "en",
  };
}
