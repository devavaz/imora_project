"use client";

import dynamic from "next/dynamic";

// Client-only deferred load, so the root layout stays a Server Component and
// the dock stays out of the critical JS path (ssr:false is client-only).
const LauncherDock = dynamic(() => import("./LauncherDock"), { ssr: false });

export default function DeferredDock() {
  return <LauncherDock />;
}
