"use client";

import { useCallback, useRef, useState } from "react";
import {
  ImageSquare,
  Pencil,
  Trash,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { isValidAssetSlotId } from "@/data/cambridge/asset-slots";
import { prepareImageForUpload } from "@/lib/prepare-image-upload";
import {
  ensureSessionCookie,
  fetchWithSessionRetry,
} from "@/lib/session-client";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface AdminImageSlotProps {
  slotId: string;
  children: React.ReactNode;
  /**
   * Always show Replace/Delete (not only on hover). Use for empty drop-zones
   * so owners don't have to hunt a hidden toolbar.
   */
  alwaysShowControls?: boolean;
  /**
   * When false, hide the Delete control (empty drop-zones that have nothing to
   * revert). Defaults to true.
   */
  allowDelete?: boolean;
  /** Extra class on the outer wrapper. */
  className?: string;
}

export function AdminImageSlot({
  slotId,
  children,
  alwaysShowControls = false,
  allowDelete = true,
  className,
}: AdminImageSlotProps) {
  const { loading: authLoading, isAdmin, user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const slotOk = isValidAssetSlotId(slotId);

  /**
   * Client may show admin UI from Firebase email while the HttpOnly __session
   * cookie is missing (localStorage stamp still "fresh"). Always re-mint right
   * before the call so intermittent 401/403 from a stale/missing cookie go away.
   */
  const ensureCookie = useCallback(async () => {
    // forceRefresh: new ID token + new session cookie every admin mutation.
    const ok = await ensureSessionCookie({ forceRefresh: true });
    if (!ok) {
      throw new Error(
        user
          ? "Could not refresh your session cookie — sign out and sign in again"
          : "Not signed in — sign in as admin, then retry",
      );
    }
  }, [user]);

  const handleUpload = useCallback(
    async (file: File) => {
      setUploading(true);
      setError(null);
      try {
        await ensureCookie();
        const prepared = await prepareImageForUpload(file);
        const form = new FormData();
        form.append("slot", slotId);
        form.append("file", prepared);
        // fetchWithSessionRetry re-mints on 401 and retries once.
        let res = await fetchWithSessionRetry("/api/admin/cambridge-assets", {
          method: "POST",
          body: form,
        });
        // Legacy servers returned 403 for missing session; heal that path too.
        if (res.status === 403 || res.status === 401) {
          const reminted = await ensureSessionCookie({ forceRefresh: true });
          if (reminted) {
            const form2 = new FormData();
            form2.append("slot", slotId);
            form2.append("file", prepared);
            res = await fetch("/api/admin/cambridge-assets", {
              method: "POST",
              body: form2,
              credentials: "same-origin",
            });
          }
        }
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          const serverMsg = (j as { error?: string }).error;
          const msg =
            serverMsg ??
            (res.status === 403
              ? "Forbidden — sign in as avazbeksj@gmail.com (or grant admin claim)"
              : res.status === 401
                ? "Session expired — sign out and sign in, then retry"
                : res.status === 413
                  ? "Image too large for the server"
                  : `Upload failed (${res.status})`);
          throw new Error(msg);
        }
        toast.success("Image uploaded — refreshing…");
        // Hard reload so Firestore override + content cache pick up the new URL.
        window.location.reload();
      } catch (e) {
        const msg = (e as Error).message || "Upload failed";
        setError(msg);
        toast.error(msg);
        setUploading(false);
      }
    },
    [slotId, ensureCookie],
  );

  const handleDelete = useCallback(async () => {
    if (!confirm("Remove this image override and revert to the default?")) return;
    setDeleting(true);
    setError(null);
    try {
      await ensureCookie();
      let res = await fetchWithSessionRetry(
        `/api/admin/cambridge-assets?slot=${encodeURIComponent(slotId)}`,
        { method: "DELETE" },
      );
      if (res.status === 403 || res.status === 401) {
        if (await ensureSessionCookie({ forceRefresh: true })) {
          res = await fetch(
            `/api/admin/cambridge-assets?slot=${encodeURIComponent(slotId)}`,
            { method: "DELETE", credentials: "same-origin" },
          );
        }
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? "Delete failed");
      }
      toast.success("Override removed — refreshing…");
      window.location.reload();
    } catch (e) {
      const msg = (e as Error).message || "Delete failed";
      setError(msg);
      toast.error(msg);
      setDeleting(false);
    }
  }, [slotId, ensureCookie]);

  // Still resolving auth — don't flash the learner-only view for the owner.
  if (authLoading) return <>{children}</>;
  if (!isAdmin) return <>{children}</>;

  // Empty/malformed slots used to show Replace and fail with "Invalid slot id".
  if (!slotOk) {
    return (
      <div className={cn("relative group/adminslot", className)}>
        {children}
        <div className="absolute top-2 right-2 z-20 opacity-0 group-hover/adminslot:opacity-100 transition-opacity pointer-events-none">
          <span className="px-2 py-1 rounded-md bg-amber-900/85 text-white text-[10px] font-medium backdrop-blur-sm">
            No upload slot on this view
          </span>
        </div>
      </div>
    );
  }

  const busy = uploading || deleting;
  const openPicker = () => {
    if (busy) return;
    fileRef.current?.click();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (busy) return;
    const f = e.dataTransfer.files?.[0];
    if (f) void handleUpload(f);
  };

  return (
    <div
      className={cn(
        "relative group/adminslot",
        alwaysShowControls && !busy && "cursor-pointer",
        dragOver && "ring-2 ring-primary/50 ring-offset-2 rounded-lg",
        className,
      )}
      onClick={(e) => {
        // Empty drop-zones: click anywhere (except toolbar) to pick a file.
        if (!alwaysShowControls || busy) return;
        const t = e.target as HTMLElement;
        if (t.closest("button, a, input, label")) return;
        openPicker();
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) setDragOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) setDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (
          e.currentTarget === e.target ||
          !e.currentTarget.contains(e.relatedTarget as Node)
        ) {
          setDragOver(false);
        }
      }}
      onDrop={onDrop}
    >
      {children}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
          e.target.value = "";
        }}
      />

      {/*
        Toolbar stays interactive (no pointer-events-none dance). On hover mode
        it fades in; alwaysShowControls keeps it solid for empty drop zones.
      */}
      <div
        className={cn(
          "absolute top-2 right-2 z-20 flex items-center gap-1 transition-opacity",
          alwaysShowControls
            ? "opacity-100"
            : "opacity-0 group-hover/adminslot:opacity-100 focus-within:opacity-100",
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openPicker();
          }}
          disabled={busy}
          title="Upload or replace image (or drag & drop)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-900/90 text-white text-[11px] font-semibold backdrop-blur-sm hover:bg-slate-900 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
        >
          {uploading ? (
            <span className="h-3 w-3 rounded-full border border-white/30 border-t-white animate-spin shrink-0" />
          ) : alwaysShowControls ? (
            <ImageSquare className="h-3 w-3 shrink-0" />
          ) : (
            <Pencil className="h-3 w-3 shrink-0" />
          )}
          {uploading ? "Uploading…" : alwaysShowControls ? "Upload" : "Replace"}
        </button>

        {allowDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void handleDelete();
            }}
            disabled={busy}
            title="Delete image override"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-rose-600/90 text-white text-[11px] font-semibold backdrop-blur-sm hover:bg-rose-700 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {deleting ? (
              <span className="h-3 w-3 rounded-full border border-white/30 border-t-white animate-spin shrink-0" />
            ) : (
              <Trash className="h-3 w-3 shrink-0" />
            )}
          </button>
        )}
      </div>

      {dragOver && !busy && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-primary/10 border-2 border-dashed border-primary/50">
          <span className="rounded-md bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-foreground shadow-sm">
            Drop image to upload
          </span>
        </div>
      )}

      {uploading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-white/70 backdrop-blur-[1px]">
          <span className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm">
            <span className="h-3 w-3 rounded-full border border-white/30 border-t-white animate-spin" />
            Uploading…
          </span>
        </div>
      )}

      {error && (
        <div className="absolute bottom-2 left-2 right-2 z-20 flex items-start gap-2 px-3 py-2 rounded-md bg-rose-900/95 text-white text-[11px] leading-snug backdrop-blur-sm shadow-md">
          <span className="flex-1 min-w-0 break-words">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 opacity-70 hover:opacity-100 mt-0.5"
            aria-label="Dismiss error"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div
        className={cn(
          "absolute bottom-2 left-2 z-20 transition-opacity pointer-events-none",
          alwaysShowControls
            ? "opacity-70"
            : "opacity-0 group-hover/adminslot:opacity-100",
        )}
      >
        <span className="px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-mono backdrop-blur-sm">
          {slotId}
        </span>
      </div>
    </div>
  );
}
