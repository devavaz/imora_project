import type { Metadata } from "next";
import { Geist, Fraunces, Newsreader } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/context/AuthContext";
import { XpPillProvider } from "@/context/XpPillContext";
import QueryProvider from "@/components/QueryProvider";
import FeedbackButton from "@/components/FeedbackButton";
import ClickSound from "@/components/ClickSound";
import { ToastHub } from "@/lib/toast";
import GoogleAnalytics from "@/components/GoogleAnalytics";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

// Examination Hall typography — used by the practice exam shell & tests landing.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  style: ["normal", "italic"],
  display: "swap",
});
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-reading",
  style: ["normal", "italic"],
  display: "swap",
});

const siteUrl = "https://get9.uz";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Get9 — Master IELTS by Doing",
    template: "%s | Get9",
  },
  description:
    "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback. Boost your band score with Get9.",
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
    "Get9",
    "IELTS online course",
    "IELTS drills",
    "IELTS mock test",
  ],
  authors: [{ name: "Get9 Education" }],
  creator: "Get9",
  publisher: "Get9 Education",
  alternates: {
    canonical: siteUrl,
  },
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
    locale: "en_US",
    url: siteUrl,
    siteName: "Get9",
    title: "Get9 — Master IELTS by Doing",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Get9 — Master IELTS by Doing",
    description:
      "Practise IELTS Listening, Reading, Writing and Speaking with real Cambridge tests, adaptive drills, and AI feedback.",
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

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Get9",
  url: siteUrl,
  logo: `${siteUrl}/icon-512.png`,
  sameAs: [],
  description: "IELTS preparation platform offering adaptive drills, Cambridge mock tests, AI writing feedback, and BBC podcast listening practice.",
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Get9",
  url: siteUrl,
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${siteUrl}/drills?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable, fraunces.variable, newsreader.variable)}>
      <body className="font-sans antialiased min-[901px]:pl-[180px]">
        <GoogleAnalytics />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <QueryProvider>
          <AuthProvider>
            <XpPillProvider>{children}</XpPillProvider>
            <FeedbackButton />
          </AuthProvider>
          <ToastHub />
          <ClickSound />
        </QueryProvider>
      </body>
    </html>
  );
}
