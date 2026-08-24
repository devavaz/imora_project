import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  PageShell,
  PAGE_DESCRIPTION_CLASS,
  PAGE_TITLE_CLASS,
} from "@/components/PageShell";
import GrammarPath from "./grammar-path";

export const metadata: Metadata = {
  title: "Grammar — General English — Imora",
  description:
    "Twelve grammar lessons on one road: the rule, the sentence learners get wrong, and three drills. Clear a tile to open the next.",
};

export default function GrammarPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide" className="max-w-[1360px]">
        <div>
          <h1 className={PAGE_TITLE_CLASS}>Grammar</h1>
          <p className={PAGE_DESCRIPTION_CLASS}>
            Twelve lessons on one road — clear a tile to open the next.
          </p>
        </div>

        <GrammarPath />
      </PageShell>
    </div>
  );
}
