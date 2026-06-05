"use client";

import { Bookmark } from "@phosphor-icons/react";
import ComingSoon from "@/components/ComingSoon";

export default function SavedPage() {
  return (
    <ComingSoon
      icon={Bookmark}
      title="Saved"
      description="Bookmark any question while you practice and revisit them here — perfect for building your own custom review list."
      iconTint="text-amber-500"
      iconBg="bg-amber-500/10"
    />
  );
}
