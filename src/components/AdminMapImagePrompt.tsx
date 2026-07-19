"use client";

import { useState } from "react";
import { Check, Copy, ImageIcon } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { isOwner } from "@/lib/admin";
import { cn } from "@/lib/utils";

/**
 * Admin-only panel: shows the AI image prompt authored with map/diagram
 * listening scripts so the owner can copy it into an image model, generate
 * art, and attach it later as mapImageUrl.
 */
export function AdminMapImagePrompt({
  imagePrompt,
  mapImageUrl,
  className,
}: {
  imagePrompt?: string;
  mapImageUrl?: string;
  className?: string;
}) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  if (!isOwner(user?.email) || !imagePrompt?.trim()) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(imagePrompt!.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers / insecure contexts
      const ta = document.createElement("textarea");
      ta.value = imagePrompt!.trim();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-amber-300/80 bg-amber-50 text-amber-950 shadow-sm",
        className,
      )}
    >
      <div className="flex items-start gap-2 px-3 py-2.5 border-b border-amber-200/80">
        <ImageIcon className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Admin · map / diagram image prompt
          </p>
          <p className="text-[11px] text-amber-800/80 mt-0.5 leading-snug">
            {mapImageUrl
              ? "Image is attached. Prompt kept for re-generation if you need a new version."
              : "Copy this into your image AI, generate the figure, then Upload it on the map area below."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className={cn(
            "shrink-0 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
            copied
              ? "border-emerald-400 bg-emerald-50 text-emerald-800"
              : "border-amber-300 bg-white text-amber-900 hover:bg-amber-100/80",
          )}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy prompt
            </>
          )}
        </button>
      </div>
      <pre className="px-3 py-2.5 text-[11px] leading-relaxed whitespace-pre-wrap font-mono text-amber-950/90 max-h-40 overflow-y-auto">
        {imagePrompt.trim()}
      </pre>
    </div>
  );
}
