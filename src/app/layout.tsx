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

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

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
});

const siteUrl = "https://get9.uz";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Get9 — Master IELTS by Doing",
    template: "%s | Get9",
  },
  description:
    "Interactive IELTS practice that builds confidence and band scores. Adaptive prep for Listening, Reading, Writing, and Speaking — trusted by thousands of students.",
  keywords: [
    "IELTS prep",
    "IELTS practice",
    "IELTS Listening",
    "IELTS Reading",
    "IELTS Writing",
    "IELTS Speaking",
    "band score",
    "test prep",
    "Get9",
    "adaptive learning",
    "IELTS study guide",
    "IELTS band improvement",
  ],
  authors: [{ name: "Get9 Education" }],
  creator: "Get9",
  publisher: "Get9 Education",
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
      "Interactive IELTS practice that builds confidence and band scores. Adaptive prep for Listening, Reading, Writing, and Speaking.",
    images: [
      {
        url: "/imora.png",
        width: 512,
        height: 512,
        alt: "Get9 — IELTS Prep Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Get9 — Master IELTS by Doing",
    description:
      "Interactive IELTS practice that builds confidence and band scores. Adaptive prep for Listening, Reading, Writing, and Speaking.",
    images: ["/imora.png"],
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable, fraunces.variable, newsreader.variable)}>
      <body className="font-sans antialiased min-[901px]:pl-[180px]">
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
