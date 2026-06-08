"use client";

import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon, UploadSimple, ArrowCounterClockwise, CheckCircle } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";

interface Slot {
  id: string;
  bookId: string;
  testNumber: number;
  kind: "writing" | "map" | "diagram";
  index: number;
  label: string;
  currentUrl: string;
  overridden: boolean;
}

export default function CambridgeImagesManager() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["adminCambridgeAssets"],
    queryFn: async () => {
      const res = await fetch("/api/admin/cambridge-assets");
      if (!res.ok) return { slots: [] as Slot[] };
      return (await res.json()) as { slots: Slot[] };
    },
    staleTime: 30_000,
  });

  const [busy, setBusy] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const refresh = () => qc.invalidateQueries({ queryKey: ["adminCambridgeAssets"] });

  const upload = useMutation({
    mutationFn: async ({ slot, file }: { slot: string; file: File }) => {
      const fd = new FormData();
      fd.append("slot", slot);
      fd.append("file", file);
      const res = await fetch("/api/admin/cambridge-assets", { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Upload failed");
      return res.json();
    },
    onMutate: ({ slot }) => setBusy(slot),
    onSuccess: () => { toast.success("Image updated — live now."); refresh(); },
    onError: (e) => toast.error(String((e as Error).message)),
    onSettled: () => setBusy(null),
  });

  const reset = useMutation({
    mutationFn: async (slot: string) => {
      const res = await fetch(`/api/admin/cambridge-assets?slot=${encodeURIComponent(slot)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Reset failed");
      return res.json();
    },
    onMutate: (slot) => setBusy(slot),
    onSuccess: () => { toast.success("Reverted to default image."); refresh(); },
    onError: (e) => toast.error(String((e as Error).message)),
    onSettled: () => setBusy(null),
  });

  const slots = data?.slots ?? [];
  // group by book → test
  const groups = new Map<string, Slot[]>();
  for (const s of slots) {
    const k = `${s.bookId} · Test ${s.testNumber}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
        <span className="flex items-center gap-2 text-sm font-bold text-foreground">
          <ImageIcon size={16} weight="duotone" className="text-blue-500" /> Test images
        </span>
        <span className="text-[11px] text-muted-foreground">{slots.length} slots · drop a PNG to replace</span>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-surface" />)}
        </div>
      ) : slots.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No image slots — seed Cambridge tests first.</p>
      ) : (
        <div className="space-y-6 p-5">
          {[...groups.entries()].map(([title, items]) => (
            <div key={title}>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {items.map((s) => {
                  const isBusy = busy === s.id;
                  return (
                    <div key={s.id} className="overflow-hidden rounded-xl border border-border bg-background">
                      <div className="relative flex h-28 items-center justify-center bg-[repeating-conic-gradient(#f0f0f4_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
                        {/* checkerboard bg so transparent PNGs are visible */}
                        {s.currentUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.currentUrl} alt={s.label} className="max-h-full max-w-full object-contain"
                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                        ) : null}
                        {s.overridden && (
                          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            <CheckCircle size={9} weight="fill" /> custom
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-[11px] font-semibold text-foreground">{s.label}</p>
                        <div className="mt-2 flex items-center gap-1.5">
                          <input ref={(el) => { inputs.current[s.id] = el; }} type="file" accept="image/*" hidden
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate({ slot: s.id, file: f }); e.target.value = ""; }} />
                          <button disabled={isBusy} onClick={() => inputs.current[s.id]?.click()}
                            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-2 py-1.5 text-[11px] font-bold text-white transition-all hover:bg-primary-hover disabled:opacity-50">
                            <UploadSimple size={12} weight="bold" /> {isBusy ? "…" : "Replace"}
                          </button>
                          {s.overridden && (
                            <button disabled={isBusy} onClick={() => reset.mutate(s.id)} title="Revert to default"
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50">
                              <ArrowCounterClockwise size={13} weight="bold" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
