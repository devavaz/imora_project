"use client";

// Registers the PWA service worker (public/sw.js) so Chrome offers the
// "Install app" button and the app can launch standalone. Mounted once in the
// root layout. Registration is skipped in dev to avoid caching surprises with
// `next dev` HMR.

import { useEffect } from "react";

export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal: the app still works, it just won't be installable.
      });
    };

    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
