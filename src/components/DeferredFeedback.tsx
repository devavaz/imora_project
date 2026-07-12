"use client";

import dynamic from "next/dynamic";

// Client-only deferred load so the root layout stays a Server Component while
// FeedbackButton stays out of the critical JS path (ssr:false is client-only).
const FeedbackButton = dynamic(() => import("./FeedbackButton"), {
  ssr: false,
});

export default function DeferredFeedback() {
  return <FeedbackButton />;
}
