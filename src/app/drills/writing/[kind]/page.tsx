import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductivePlayer from "@/components/drills/productive/player";
import { findKind, kindsFor } from "@/data/drills/productive/kinds";

type Params = { kind: string };

export function generateStaticParams(): Params[] {
  return kindsFor("writing")
    .filter((k) => !k.href)
    .map((k) => ({ kind: k.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { kind } = await params;
  const def = findKind("writing", kind);
  if (!def) return {};
  return {
    title: `${def.label} — IELTS Writing Drill | Imora`,
    description: def.blurb,
    alternates: { canonical: `https://imora.uz/drills/writing/${def.slug}` },
  };
}

export default async function WritingDrillPage({ params }: { params: Promise<Params> }) {
  const { kind } = await params;
  const def = findKind("writing", kind);
  if (!def || def.href) notFound();
  return <ProductivePlayer kind={def} />;
}
