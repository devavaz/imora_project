"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PaperPlaneTilt, CheckCircle, ArrowSquareOut } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { TELEGRAM_BOT_URL } from "@/lib/telegram";
import { SectionHead } from "@/app/profile/section-card";

interface ReminderStatus {
  linked: boolean;
  enabled: boolean;
  hour: number;
  timezone: string;
  username: string | null;
  /** A Telegram user confirmed in the bot; the owner approves (or not) here. */
  pendingConfirm: { username: string | null; name: string | null } | null;
}

const browserTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tashkent";
  } catch {
    return "Asia/Tashkent";
  }
};

export default function TelegramReminderCard({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const [waiting, setWaiting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: status, isLoading } = useQuery<ReminderStatus>({
    queryKey: ["telegramReminders"],
    queryFn: async () => {
      const res = await fetch("/api/telegram/reminders");
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
    setWaiting(false);
  }, []);

  // While waiting for the user to tap Start and then confirm in Telegram, poll
  // until linked. The bot binds on the confirm button, not on Start.
  const startPolling = useCallback(() => {
    setWaiting(true);
    let tries = 0;
    pollRef.current = setInterval(async () => {
      tries++;
      try {
        const res = await fetch("/api/telegram/reminders");
        if (res.ok) {
          const s: ReminderStatus = await res.json();
          if (s.linked) {
            qc.setQueryData(["telegramReminders"], s);
            stopPolling();
            toast.success(
              s.pendingConfirm
                ? "Confirmed in Telegram — one more tap: approve it below."
                : "Telegram linked! You'll get daily reminders.",
            );
            return;
          }
        }
      } catch {
        /* offline for a moment — the next tick retries */
      }
      if (tries >= 40) {
        stopPolling();
        toast.error("Didn’t finish linking? Open the bot, tap Start, then confirm.");
      }
    }, 3000);
  }, [qc, stopPolling]);

  useEffect(() => () => stopPolling(), [stopPolling]);

  // ── Link ──
  const link = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/telegram/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: browserTz() }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<{ linked: boolean; method: string; url?: string }>;
    },
    onSuccess: (data) => {
      if (data.linked) {
        qc.invalidateQueries({ queryKey: ["telegramReminders"] });
        toast.success("Telegram linked! You'll get daily reminders.");
      } else if (data.url) {
        window.open(data.url, "_blank", "noopener");
        startPolling();
      }
    },
    onError: () => toast.error("Couldn't start linking — try again."),
  });

  // ── Toggle / hour ──
  const patch = useMutation({
    mutationFn: async (body: { enabled?: boolean; hour?: number }) => {
      const res = await fetch("/api/telegram/reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<ReminderStatus>;
    },
    onSuccess: (s) => qc.setQueryData(["telegramReminders"], s),
    onError: () => toast.error("Couldn't save — try again."),
  });

  // ── Approve — the owner's half of the link handshake ──
  // The bot's Confirm proved who owns the Telegram; this press, made signed
  // in, proves who owns the account. Until it lands, reminders flow but the
  // Mini App does not open this account.
  const approve = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/telegram/reminders/confirm", { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["telegramReminders"] });
      toast.success("Approved — the Telegram app now opens your account.");
    },
    onError: () => toast.error("Couldn't approve — try again."),
  });

  // ── Unlink ──
  const unlink = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/telegram/reminders", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["telegramReminders"] });
      toast.success("Telegram unlinked.");
    },
    onError: () => toast.error("Couldn't unlink — try again."),
  });

  return (
    <section className="pane p-5 max-md:p-4">
      {/* The header is the profile page's own `SectionHead`, imported rather
        * than re-measured: this card sits between AI grading and Invite in the
        * same column, and a header approximated here is a header that drifts
        * the first time that one moves. */}
      <SectionHead icon={PaperPlaneTilt} title="Telegram reminders" />

      {isLoading ? (
        <div className="h-10 w-full rounded-lg skeleton" />
      ) : status?.linked ? (
        <div className="space-y-4">
          {status.pendingConfirm ? (
            /* The security moment: this names who pressed Confirm in the bot,
             * and only the owner, reading it signed in, can approve. If the
             * name is a stranger's, the link URL leaked — unlink. */
            <div className="space-y-2.5 rounded-lg bg-amber-50 px-3.5 py-3 ring-1 ring-amber-200/60">
              <p className="text-sm font-semibold text-amber-900">
                {status.pendingConfirm.username
                  ? `@${status.pendingConfirm.username}`
                  : status.pendingConfirm.name || "A Telegram user"}{" "}
                confirmed in Telegram
              </p>
              <p className="text-xs leading-relaxed text-amber-800/90">
                Approve so the Imora app inside that Telegram can open your
                account. If this isn&apos;t you, unlink instead.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  onClick={() => approve.mutate()}
                  disabled={approve.isPending}
                  className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-black text-white transition-all hover:bg-amber-600 active:scale-[0.99] disabled:opacity-60"
                >
                  {approve.isPending ? "Approving…" : "Yes, it's me — approve"}
                </button>
                <button
                  onClick={() => unlink.mutate()}
                  disabled={unlink.isPending}
                  className="rounded-lg px-3 py-2 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                >
                  Not me — unlink
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3.5 py-2.5 ring-1 ring-emerald-200/60">
              <CheckCircle size={18} weight="fill" className="shrink-0 text-emerald-500" />
              <p className="text-sm font-semibold text-emerald-800">
                Linked{status.username ? ` as @${status.username}` : ""}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Daily reminder</p>
              <p className="mt-0.5 text-xs text-muted">
                {status.enabled ? "On" : "Paused"} · {status.timezone.replace(/_/g, " ")}
              </p>
            </div>
            <Toggle
              checked={status.enabled}
              onChange={(c) => patch.mutate({ enabled: c })}
            />
          </div>

          {status.enabled && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">Send at</p>
              <label className="sr-only" htmlFor="telegram-hour">
                Reminder hour
              </label>
              <select
                id="telegram-hour"
                value={status.hour}
                onChange={(e) => patch.mutate({ hour: Number(e.target.value) })}
                disabled={patch.isPending}
                className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-sm font-semibold text-foreground"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => unlink.mutate()}
            disabled={unlink.isPending}
            className="text-xs font-bold text-rose-500 transition-colors hover:text-rose-600 disabled:opacity-50"
          >
            Unlink Telegram
          </button>
        </div>
      ) : waiting ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-surface px-3.5 py-3">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            <p className="text-sm font-medium text-foreground">
              Waiting for you to tap <b>Start</b>, then confirm, in Telegram…
            </p>
          </div>
          <a
            href={TELEGRAM_BOT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-primary hover:underline"
          >
            Didn’t open? Tap here to open the bot
          </a>
          <button
            onClick={stopPolling}
            className="text-xs font-bold text-muted transition-colors hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted">
            A morning message with today&apos;s study-plan tasks — with one-tap
            links straight to each drill and test.
          </p>
          <button
            onClick={() => link.mutate()}
            disabled={link.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2AABEE] px-4 py-3 text-sm font-black text-white transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
          >
            <PaperPlaneTilt size={16} weight="fill" />
            {link.isPending ? "Starting…" : "Link Telegram"}
            <ArrowSquareOut size={14} weight="bold" className="opacity-80" />
          </button>
        </div>
      )}
    </section>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-primary" : "bg-slate-300"}`}
      aria-pressed={checked}
      aria-label={checked ? "Turn reminders off" : "Turn reminders on"}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`}
      />
    </button>
  );
}
