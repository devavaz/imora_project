import Navbar from "@/components/Navbar";
import {
  getDailyLevelMatrix,
  getDrillTypeCounts,
} from "@/data/drills/queries";
import { DrillsClient } from "./drills-client";

export default async function DrillsPage() {
  const [cambridgeCounts, dailyLevelMatrix] = await Promise.all([
    getDrillTypeCounts(),
    getDailyLevelMatrix(),
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <DrillsClient
        cambridgeCounts={cambridgeCounts}
        dailyLevelMatrix={dailyLevelMatrix}
      />
    </div>
  );
}
