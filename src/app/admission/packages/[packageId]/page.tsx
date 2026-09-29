import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";

import { ADMISSION_PACKAGES, findAdmissionPackage } from "@/data/admission/packages";
import { getAdmissionPackageSources } from "@/data/admission/sources";
import { PackageClient } from "./package-client";

/**
 * Prebuilt at deploy time, one page per package.
 *
 * The catalogue is 24 fixed countries that only change when someone edits the
 * data, so there is nothing to work out per request: these pages were being
 * rendered on demand by a function when they could be finished files on the
 * CDN.
 *
 * What that public file holds is the lesson list — titles, minutes, lock state
 * — and the package's bibliography. No lesson body, and no paid text: the
 * registers are the evidence a reader weighs *before* paying, the same way a
 * course's curriculum page prints its works, and evidence behind the paywall
 * persuades nobody. The lesson pages themselves stay on-demand and gate both
 * their text and their citations behind the Admission check.
 */
export function generateStaticParams() {
  return ADMISSION_PACKAGES.map((pkg) => ({ packageId: pkg.slug }));
}

/**
 * A package's painted banner, if one has been built: the `<slug>-hero` set in
 * `public/admission/packages/`, written by
 * `scripts/admission/build-package-banners.mjs`. Checked at build time, so a
 * package without one renders the plain header and drop-in is the whole
 * rollout — no list to keep in step.
 */
function packageBanner(slug: string): string | null {
  const base = `/admission/packages/${slug}-hero`;
  return existsSync(path.join(process.cwd(), "public", `${base}.webp`)) ? base : null;
}

interface Props {
  params: Promise<{ packageId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { packageId } = await params;
  const pkg = findAdmissionPackage(packageId);
  if (!pkg) return { title: "Admission" };
  return {
    title: `${pkg.title} — Admission`,
    description: pkg.tagline,
  };
}

export default async function AdmissionPackageRoute({ params }: Props) {
  const { packageId } = await params;
  // The citation registry is a barrel of thirty-four files and stays on the
  // server; this one package's lists travel down as a prop, exactly as the
  // course curriculum page is handed its course's (see `content/README.md`).
  return <PackageClient sources={await getAdmissionPackageSources(packageId)} banner={packageBanner(packageId)} />;
}
