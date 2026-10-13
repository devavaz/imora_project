"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { openPathToGuests } from "@/lib/guest-open-path";

/** Rendered by a page a guest may see whatever its URL — see `lib/guest-open-path`. */
export default function OpenToGuests() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) openPathToGuests(pathname);
  }, [pathname]);
  return null;
}
