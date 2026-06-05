import type { Metadata } from "next";
import { Geist, Fraunces, Newsreader } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/context/AuthContext";
import { XpPillProvider } from "@/context/XpPillContext";
import QueryProvider from "@/components/QueryProvider";
import FeedbackButton from "@/components/FeedbackButton";
import { Toaster } from "sonner";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

// Examination Hall typography — used by the practice exam shell & tests landing.
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-reading",
  style: ["normal", "italic"],
});

const siteUrl = "https://imoraielts.uz";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Imora IELTS — Master IELTS by Doing",
    template: "%s | Imora IELTS",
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
    "Imora IELTS",
    "adaptive learning",
    "IELTS study guide",
    "IELTS band improvement",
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
    locale: "en_US",
    url: siteUrl,
    siteName: "Imora IELTS",
    title: "Imora IELTS — Master IELTS by Doing",
    description:
      "Interactive IELTS practice that builds confidence and band scores. Adaptive prep for Listening, Reading, Writing, and Speaking.",
    images: [
      {
        url: "/imora.png",
        width: 512,
        height: 512,
        alt: "Imora IELTS — IELTS Prep Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Imora IELTS — Master IELTS by Doing",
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
      <body className="font-sans antialiased min-[901px]:pl-[184px]">
        <QueryProvider>
          <AuthProvider>
            <XpPillProvider>{children}</XpPillProvider>
            <FeedbackButton />
          </AuthProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              classNames: {
                toast: "rounded-2xl border border-border bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)] backdrop-blur-md p-4 gap-3",
                title: "text-sm font-bold text-foreground",
                description: "text-[11px] font-bold uppercase tracking-wider text-muted mt-0.5",
                success: "border-emerald-200/60 bg-emerald-50/95 text-emerald-700",
                error: "border-red-200/60 bg-red-50/95 text-red-700",
                warning: "border-amber-200/60 bg-amber-50/95 text-amber-700",
                info: "border-blue-200/60 bg-blue-50/95 text-blue-700",
                icon: "text-lg",
              },
            }}
          />
        </QueryProvider>
      </body>

    </html>
  );
}
