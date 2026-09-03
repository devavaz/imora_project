import type { Metadata } from "next";

import { ADMISSION_PACKAGES, findAdmissionPackage } from "@/data/admission/packages";
import { PackageClient } from "./package-client";

/**
 * Prebuilt at deploy time, one page per package.
 *
 * The catalogue is 24 fixed countries that only change when someone edits the
 * data, so there is nothing to work out per request: these pages were being
 * rendered on demand by a function when they could be finished files on the
 * CDN. Only the lesson list is here — titles, minutes and lock state — so
 * nothing paid is baked into a public file. The lesson pages themselves stay
 * on-demand for exactly that reason.
 */
export function generateStaticParams() {
  return ADMISSION_PACKAGES.map((pkg) => ({ packageId: pkg.slug }));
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

export default function AdmissionPackageRoute() {
  return <PackageClient />;
}
