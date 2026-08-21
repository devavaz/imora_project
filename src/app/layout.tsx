import { jsonLdString } from "@/lib/json-ld";
import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/context/AuthContext";
import { XpPillProvider } from "@/context/XpPillContext";
import QueryProvider from "@/components/QueryProvider";
import AuthGate from "@/components/AuthGate";
import DeferredFeedback from "@/components/DeferredFeedback";
import ClickSound from "@/components/ClickSound";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import { ToastHub } from "@/lib/toast";
import XpFlyIn from "@/components/XpFlyIn";
import SaleBanner from "@/components/SaleBanner";
import GoogleAnalytics from "@/components/GoogleAnalytics";

// Only the app UI font on every page. Exam display/reading fonts load in
// tests/(exam)/layout.tsx so home/drills/courses don't pay for serif files.
const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });

const siteUrl = "https://imora.uz";

// Full homepage screenshot hosted on R2 (not in the repo). Used for Telegram,
// iMessage, Twitter/X, Slack, etc. when someone shares imora.uz.
const ogImageUrl = `${(process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "https://pub-8ded9935e6554ec6883dd8184b1e8e0f.r2.dev").replace(/\/+$/, "")}/site/og-home.jpg`;
const ogImages = [
  {
    url: ogImageUrl,
    width: 1200,
    height: 682,
    alt: "Imora — opens a new world",
    type: "image/jpeg",
  },
];

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Imora — Master IELTS by Doing",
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
    title: "Imora — Master IELTS by Doing",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
    images: ogImages,
  },
  twitter: {
    card: "summary_large_image",
    title: "Imora — Master IELTS by Doing",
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
  themeColor: "#2ecc71",
  viewportFit: "cover",
  colorScheme: "light",
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Imora",
  url: siteUrl,
  logo: `${siteUrl}/icon-512.png`,
  sameAs: ["https://t.me/imorauzbot", "https://t.me/askget9"],
  description: "IELTS preparation platform offering adaptive drills, Cambridge mock tests, AI writing feedback, and BBC podcast listening practice.",
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Imora",
  url: siteUrl,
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
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body className="font-sans antialiased min-[901px]:pl-[180px]">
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
        <QueryProvider>
          <AuthProvider>
            <AuthGate>
              <XpPillProvider>
                {/* Promo bar sits in the body flow, right of the fixed sidebar. */}
                <SaleBanner />
                <div id="app-main">{children}</div>
              </XpPillProvider>
            </AuthGate>
            {/* Outside AuthGate so it can pop in on sign-in and never sits under the locked inert shell. */}
            <DeferredFeedback />
          </AuthProvider>
          <ToastHub />
          <XpFlyIn />
          <ClickSound />
          <ServiceWorkerRegistrar />
        </QueryProvider>
      </body>
    </html>
  );
}
