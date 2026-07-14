"use client";

import { useRef, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isOwner } from "@/lib/admin";
import { isValidAssetSlotId } from "@/data/cambridge/asset-slots";

interface AdminImageSlotProps {
  slotId: string;
  children: React.ReactNode;
}

export function AdminImageSlot({ slotId, children }: AdminImageSlotProps) {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOwner(user?.email)) return <>{children}</>;

  // Empty/malformed slots used to show Replace and fail with "Invalid slot id".
  if (!isValidAssetSlotId(slotId)) {
    return (
      <div className="relative group/adminslot">
        {children}
        <div className="absolute top-2 right-2 z-20 opacity-0 group-hover/adminslot:opacity-100 transition-opacity pointer-events-none">
          <span className="px-2 py-1 rounded-md bg-amber-900/85 text-white text-[10px] font-medium backdrop-blur-sm">
            No upload slot on this view
          </span>
        </div>
      </div>
    );
  }

  const handleUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("slot", slotId);
      form.append("file", file);
      const res = await fetch("/api/admin/cambridge-assets", { method: "POST", body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? "Upload failed");
      }
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Remove this image override and revert to the default?")) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/cambridge-assets?slot=${encodeURIComponent(slotId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? "Delete failed");
      }
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  };

  const busy = uploading || deleting;

  return (
    <div className="relative group/adminslot">
      {children}

      {/* Hover toolbar — top-right corner */}
      <div className="absolute top-2 right-2 z-20 flex items-center gap-1 opacity-0 group-hover/adminslot:opacity-100 focus-within:opacity-100 transition-opacity pointer-events-none group-hover/adminslot:pointer-events-auto focus-within:pointer-events-auto">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          title="Upload / replace image"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-900/85 text-white text-[11px] font-semibold backdrop-blur-sm hover:bg-slate-900 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {uploading ? (
            <span className="h-3 w-3 rounded-full border border-white/30 border-t-white animate-spin shrink-0" />
          ) : (
            <Pencil className="h-3 w-3 shrink-0" />
          )}
          {uploading ? "Uploading…" : "Replace"}
        </button>

        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={busy}
          title="Delete image override"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-rose-600/90 text-white text-[11px] font-semibold backdrop-blur-sm hover:bg-rose-700 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {deleting ? (
            <span className="h-3 w-3 rounded-full border border-white/30 border-t-white animate-spin shrink-0" />
          ) : (
            <Trash2 className="h-3 w-3 shrink-0" />
          )}
        </button>
      </div>

      {/* Error toast */}
      {error && (
        <div className="absolute bottom-2 left-2 right-2 z-20 flex items-center gap-2 px-3 py-2 rounded-md bg-rose-900/90 text-white text-[11px] backdrop-blur-sm">
          <span className="flex-1 min-w-0 truncate">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Slot ID label — very faint, for reference */}
      <div className="absolute bottom-2 left-2 z-20 opacity-0 group-hover/adminslot:opacity-100 transition-opacity pointer-events-none">
        <span className="px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-mono backdrop-blur-sm">
          {slotId}
        </span>
      </div>
    </div>
  );
}
