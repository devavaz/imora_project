"use client";

import dynamic from "next/dynamic";

// Same reasoning as DeferredFeedback: keep the root layout a Server
// Component and keep motion/react + the video sheet out of the critical JS
// path (ssr:false is client-only).
const HowToUseButton = dynamic(() => import("./how-to-use/HowToUseButton"), {
  ssr: false,
});

export default function DeferredHowToUse() {
  return <HowToUseButton />;
}
