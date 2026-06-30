import Navbar from "@/components/Navbar";
import { VocabularyClient } from "./vocabulary-client";

export default function VocabularyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <VocabularyClient />
    </div>
  );
}
