import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";

import { ADMISSION_PACKAGES, findAdmissionPackage } from "@/data/admission/packages";
import { getAdmissionPackageSources } from "@/data/admission/sources";
import { PackageClient } from "./package-client";
import { ogImages } from "@/lib/og";
import { OG_LOCALE, SITE_URL } from "@/lib/seo";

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
 * `scripts/admission/build-package-banners.mjs`. Checked at build time, so
 * drop-in is the whole rollout — no list to keep in step.
 *
 * A country whose own banner is not painted yet borrows the neutral campus
 * scene the `foundation` package carries, rather than falling back to the plain
 * header. The flag chip over it says which country it is. Painting that
 * country's `<slug>-hero` set replaces it with no change here. A package that
 * is not a country (the application path) keeps the plain header.
 */
function bannerFor(slug: string): string | null {
  const base = `/admission/packages/${slug}-hero`;
  return existsSync(path.join(process.cwd(), "public", `${base}.webp`)) ? base : null;
}

function packageBanner(slug: string): string | null {
  return bannerFor(slug) ?? (findAdmissionPackage(slug)?.country ? bannerFor("foundation") : null);
}

interface Props {
  params: Promise<{ packageId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { packageId } = await params;
  const pkg = findAdmissionPackage(packageId);
  if (!pkg) return { title: "Admission" };
  const title = `${pkg.title} — Admission`;
  const url = `${SITE_URL}/admission/packages/${pkg.slug}`;
  // The lessons are written in Uzbek, so the page declares it.
  return {
    title,
    description: pkg.tagline,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${title} | Imora`, description: pkg.tagline, url, locale: OG_LOCALE.uz },
  };
}

export default async function AdmissionPackageRoute({ params }: Props) {
  const { packageId } = await params;
  // The citation registry is a barrel of thirty-four files and stays on the
  // server; this one package's lists travel down as a prop, exactly as the
  // course curriculum page is handed its course's (see `content/README.md`).
  return <PackageClient sources={await getAdmissionPackageSources(packageId)} banner={packageBanner(packageId)} />;
}
