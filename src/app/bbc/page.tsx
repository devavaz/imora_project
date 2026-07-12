import { BbcRunner, type BbcEpisode } from "./bbc-runner";
import episodes from "@/data/bbc/episodes.json";

/**
 * LOCAL-ONLY BBC 6 Minute English test page (personal study use).
 * Gitignored — never committed, never deployed, never on R2.
 */
export const metadata = { title: "BBC 6 Minute English (local test)" };

export default function BbcPage() {
  return <BbcRunner episodes={episodes as unknown as BbcEpisode[]} />;
}
