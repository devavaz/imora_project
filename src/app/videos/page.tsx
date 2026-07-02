import type { Metadata } from "next";
import VideosClient from "./videos-client";

export const metadata: Metadata = {
  title: "Study Videos — Watch & Take Notes | Get9",
  description: "Curated IELTS YouTube videos for Listening, Reading, Writing and Speaking. Watch expert lessons and capture timestamped notes in one place.",
  alternates: { canonical: "https://get9.uz/videos" },
};

export default function VideosPage() {
  return <VideosClient />;
}
