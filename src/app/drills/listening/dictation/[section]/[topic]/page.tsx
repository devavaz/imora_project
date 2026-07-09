import { notFound } from "next/navigation";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DictationTopicClient } from "./dictation-topic-client";
import Navbar from "@/components/Navbar";

interface Props {
  params: Promise<{ section: string; topic: string }>;
}

function loadSection(sectionId: number) {
  try {
    const raw = readFileSync(
      join(process.cwd(), `src/data/dictation/section${sectionId}.json`),
      "utf-8"
    );
    return JSON.parse(raw) as {
      section: number;
      topics: {
        id: number;
        title: string;
        audioFile: string;
        sentences: { id: number; text: string; answers: string[] }[];
      }[];
    };
  } catch {
    return null;
  }
}

export async function generateStaticParams() {
  const params: { section: string; topic: string }[] = [];
  for (let s = 1; s <= 9; s++) {
    const data = loadSection(s);
    if (!data) continue;
    for (const t of data.topics) {
      params.push({ section: String(s), topic: String(t.id) });
    }
  }
  return params;
}

export async function generateMetadata({ params }: Props) {
  const { section, topic } = await params;
  const data = loadSection(Number(section));
  const topicData = data?.topics.find((t) => t.id === Number(topic));
  if (!topicData) return {};
  return {
    title: `Topic ${topicData.id}: ${topicData.title} | Section ${section} | Dictation | Get9`,
  };
}

export default async function DictationTopicPage({ params }: Props) {
  const { section, topic } = await params;
  const sectionId = Number(section);
  const topicId = Number(topic);

  const data = loadSection(sectionId);
  if (!data) notFound();

  const topicData = data.topics.find((t) => t.id === topicId);
  if (!topicData) notFound();

  const totalTopics = data.topics.length;
  const prevId = topicId > 1 ? topicId - 1 : null;
  const nextId = topicId < totalTopics ? topicId + 1 : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <DictationTopicClient
        key={`${sectionId}-${topicId}`}
        topic={topicData}
        sectionId={sectionId}
        totalTopics={totalTopics}
        prevId={prevId}
        nextId={nextId}
      />
    </div>
  );
}
