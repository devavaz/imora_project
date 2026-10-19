import { jsonLdString } from "@/lib/json-ld";
import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/context/AuthContext";
import { XpPillProvider } from "@/context/XpPillContext";
import QueryProvider from "@/components/QueryProvider";
import AuthGate from "@/components/AuthGate";
import DeferredDock from "@/components/DeferredDock";
import DeferredHowToUse from "@/components/DeferredHowToUse";
import ClickSound from "@/components/ClickSound";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import { ToastHub } from "@/lib/toast";
import XpFlyIn from "@/components/XpFlyIn";
import SaleBanner from "@/components/SaleBanner";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { SpeedInsights } from "@vercel/speed-insights/next";
import PostHogProvider from "@/components/PostHogProvider";
import InviteCapture from "@/components/InviteCapture";
import { ogImages, ogImageUrl } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
// Only the app UI font on every page. Exam display/reading fonts load in
// tests/(exam)/layout.tsx so home/drills/courses don't pay for serif files.
const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });

const siteUrl = SITE_URL;


export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Imora — Master English by Doing",
    template: "%s | Imora",
  },
  description:
    "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback. Boost your band score with Imora.",
  keywords: [
    "IELTS preparation",
    "IELTS practice tests",
    "IELTS listening practice",
    "IELTS reading practice",
    "IELTS writing feedback",
    "IELTS speaking practice",
    "Cambridge IELTS",
    "band score improvement",
    "IELTS band 7",
    "IELTS band 8",
    "IELTS band 9",
    "Imora",
    "IELTS online course",
    "IELTS drills",
    "IELTS mock test",
  ],
  authors: [{ name: "Imora Education" }],
  creator: "Imora",
  publisher: "Imora Education",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: siteUrl,
    siteName: "Imora",
    title: "Imora — Master English by Doing",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
    images: ogImages,
  },
  twitter: {
    card: "summary_large_image",
    title: "Imora — Master English by Doing",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
    images: [ogImageUrl],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#6db802",
  viewportFit: "cover",
  colorScheme: "light",
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Imora",
  url: siteUrl,
  logo: `${siteUrl}/icon-512.png`,
  alternateName: ["Imora.uz", "Imora IELTS"],
  sameAs: ["https://t.me/imorauzbot", "https://t.me/imorasupport"],
  knowsLanguage: "en",
  description: "IELTS preparation platform offering adaptive drills, Cambridge mock tests, AI writing feedback, and BBC podcast listening practice.",
};

// `name` + `alternateName` are what Google reads for the site name shown above
// the blue link, so both spellings a student might type resolve to one brand.
const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Imora",
  alternateName: ["Imora.uz", "Imora IELTS"],
  url: siteUrl,
  inLanguage: "en",
};

// The main sections, named the way the footer names them. A hint to search
// engines about which pages are the site's primary doors (sitelinks are still
// Google's call); every entry here is a link the visitor can see and click.
const siteNavSchema = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: [
    ["Mock tests", "/tests"],
    ["Drills", "/drills"],
    ["Courses", "/courses"],
    ["Study destinations", "/admission"],
    ["Career maps", "/job"],
    ["Majors map", "/majors"],
    ["Pricing", "/pricing"],
  ].map(([name, path], i) => ({
    "@type": "SiteNavigationElement",
    position: i + 1,
    name,
    url: `${siteUrl}${path}`,
  })),
};

const r2PublicHost = (() => {
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "";
  try {
    return raw ? new URL(raw).origin : null;
  } catch {
    return null;
  }
})();

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    /* suppressHydrationWarning: the script below sets data-rail on <html>
       before React hydrates it. */
    <html lang="en" className={cn("font-sans", geist.variable)} suppressHydrationWarning>
      <body className="font-sans antialiased transition-[padding] duration-200 min-[901px]:pl-[var(--rail)]">
        {/* Restores the collapsed rail before first paint. From React it
            would land after hydration, and the page would open wide and then
            jump 136px left. Key shared with RAIL_STORAGE_KEY in Navbar. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("imora:rail")==="collapsed")document.documentElement.dataset.rail="collapsed"}catch(e){}`,
          }}
        />
        {/* Body-ok resource hints — warm auth + media origins before first request. */}
        <link rel="preconnect" href="https://identitytoolkit.googleapis.com" />
        <link rel="dns-prefetch" href="https://identitytoolkit.googleapis.com" />
        <a
          href="#app-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
        >
          Skip to content
        </a>
        {r2PublicHost && (
          <>
            <link rel="preconnect" href={r2PublicHost} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={r2PublicHost} />
          </>
        )}
        <GoogleAnalytics />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(websiteSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(siteNavSchema) }}
        />
        <QueryProvider>
          <AuthProvider>
            {/* Inside AuthProvider: identifying the account is half its job. */}
            <PostHogProvider />
            {/* Redeems ?invite=… once there is an account to redeem it into. */}
            <InviteCapture />
            <AuthGate>
              <XpPillProvider>
                {/* Promo bar sits in the body flow, right of the fixed sidebar. */}
                <SaleBanner />
                <div id="app-main">{children}</div>
              </XpPillProvider>
            </AuthGate>
            {/* Outside AuthGate so it can pop in on sign-in and never sits under the locked inert shell. */}
            <DeferredDock />
            <DeferredHowToUse />
          </AuthProvider>
          <ToastHub />
          <XpFlyIn />
          <ClickSound />
          <ServiceWorkerRegistrar />
        </QueryProvider>
        {/* Real-visitor load times (LCP, INP, CLS) per route. Same-origin
            script and beacon under /_vercel, so the CSP needs no new host. */}
        <SpeedInsights />
      </body>
    </html>
  );
}
