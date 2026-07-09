import { notFound } from "next/navigation";
import section1Data from "@/data/dictation/section1.json";
import { DictationTopicClient } from "./dictation-topic-client";
import Navbar from "@/components/Navbar";

interface Props {
  params: Promise<{ topic: string }>;
}

export async function generateStaticParams() {
  return section1Data.topics.map((t) => ({ topic: String(t.id) }));
}

export async function generateMetadata({ params }: Props) {
  const { topic } = await params;
  const topicData = section1Data.topics.find((t) => t.id === Number(topic));
  if (!topicData) return {};
  return {
    title: `Topic ${topicData.id}: ${topicData.title} | Dictation | Get9`,
  };
}

export default async function DictationTopicPage({ params }: Props) {
  const { topic } = await params;
  const topicId = Number(topic);
  const topicData = section1Data.topics.find((t) => t.id === topicId);
  if (!topicData) notFound();

  const totalTopics = section1Data.topics.length;
  const prevId = topicId > 1 ? topicId - 1 : null;
  const nextId = topicId < totalTopics ? topicId + 1 : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <DictationTopicClient
        key={topicData.id}
        topic={topicData}
        totalTopics={totalTopics}
        prevId={prevId}
        nextId={nextId}
      />
    </div>
  );
}
