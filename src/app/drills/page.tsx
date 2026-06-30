import Navbar from "@/components/Navbar";
import {
  getDailyLevelMatrix,
  getDrillTypeCounts,
  getListeningDrillTypeCounts,
} from "@/data/drills/queries";
import { DrillsClient } from "./drills-client";

// Drill type/level counts are static between drill-seed runs. ISR-cache the hub
// for an hour rather than re-reading the drill aggregates on every visit.
export const revalidate = 3600;

export default async function DrillsPage() {
  const [cambridgeCounts, listeningCounts, dailyLevelMatrix] = await Promise.all([
    getDrillTypeCounts(),
    getListeningDrillTypeCounts(),
    getDailyLevelMatrix(),
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <DrillsClient
        cambridgeCounts={cambridgeCounts}
        listeningCounts={listeningCounts}
        dailyLevelMatrix={dailyLevelMatrix}
      />
    </div>
  );
}
