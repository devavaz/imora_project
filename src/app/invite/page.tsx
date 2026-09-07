"use client";

/**
 * The invite screen. One code, one button, and a plain statement of the deal.
 *
 * The share action is a Telegram deep link before it is a copy button, because
 * that is where this link is actually sent in Uzbekistan — a "copy to
 * clipboard" that leaves the reader to find the chat themselves is a step
 * where most of them stop. `navigator.share` is preferred when the browser
 * has it (it opens the phone's own sheet, Telegram included); the copy button
 * stays as the thing that always works.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  CheckCircle,
  Copy,
  GiftIcon,
  PaperPlaneTilt,
  ShareNetwork,
  UsersThree,
} from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { PageShell, PageHeader } from "@/components/PageShell";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import { track } from "@/lib/analytics/client";
import { INVITE_REWARD_DAYS, INVITE_TRIAL_DAYS } from "@/lib/invites/config";
import type { InviteSummary } from "@/lib/invites/types";

const SHARE_TEXT = `Men IELTS'ga Imora'da tayyorlanyapman — havolam orqali kirsang, ${INVITE_TRIAL_DAYS} kunlik Pro tekin:`;

function telegramShareUrl(url: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(SHARE_TEXT)}`;
}

export default function InvitePage() {
  const { user, loading } = useAuth();
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery<InviteSummary>({
    queryKey: ["invites", "me"],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await fetch("/api/invites/me", { credentials: "same-origin" });
      if (!res.ok) throw new Error("Could not load your invite link");
      return res.json();
    },
    staleTime: 60_000,
  });

  async function copyLink() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      track("invite_shared", { method: "copy" });
    } catch {
      toast.error("Couldn't copy — select the link and copy it manually");
    }
  }

  async function shareLink() {
    if (!data) return;
    // Feature-detected rather than UA-sniffed; desktop Chrome has no sheet.
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Imora", text: SHARE_TEXT, url: data.shareUrl });
        track("invite_shared", { method: "native" });
        return;
      } catch {
        // A dismissed share sheet throws. That is a cancel, not a failure —
        // fall through to Telegram rather than showing an error.
      }
    }
    track("invite_shared", { method: "telegram" });
    window.open(telegramShareUrl(data.shareUrl), "_blank", "noopener,noreferrer");
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <PageShell as="main" width="narrow">
        <PageHeader
          title="Invite a friend"
          description={`They get ${INVITE_TRIAL_DAYS} days of Pro when they join. You get ${INVITE_REWARD_DAYS} days when they upgrade.`}
        />

        {!user && !loading ? (
          <div className="pane p-6 text-center">
            <p className="text-sm font-semibold text-foreground">
              Sign in to get your invite link
            </p>
            <Link
              href="/login"
              className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <section className="pane p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Your link
              </p>
              <p
                className="mt-2 break-all rounded-lg bg-muted/40 px-3 py-2.5 font-mono text-sm text-foreground"
                aria-live="polite"
              >
                {isLoading || !data ? "Loading…" : data.shareUrl}
              </p>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={shareLink}
                  disabled={!data}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white transition-opacity disabled:opacity-50"
                >
                  <PaperPlaneTilt size={16} weight="fill" />
                  Send to a friend
                </button>
                <button
                  type="button"
                  onClick={copyLink}
                  disabled={!data}
                  aria-label="Copy invite link"
                  className="flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted/40 disabled:opacity-50"
                >
                  {copied ? (
                    <CheckCircle size={16} weight="fill" className="text-primary" />
                  ) : (
                    <Copy size={16} weight="bold" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>

              {data && (
                <p className="mt-3 text-center text-[11px] font-medium text-muted-foreground">
                  Code <span className="font-mono font-bold">{data.code}</span> ·{" "}
                  {data.trialsLeft} free trials left to give
                </p>
              )}
            </section>

            <section className="grid grid-cols-3 gap-3">
              <Stat
                icon={<UsersThree size={18} weight="duotone" />}
                value={data?.invitedCount ?? 0}
                label="Joined"
              />
              <Stat
                icon={<ShareNetwork size={18} weight="duotone" />}
                value={data?.convertedCount ?? 0}
                label="Upgraded"
              />
              <Stat
                icon={<GiftIcon size={18} weight="duotone" />}
                value={data?.daysEarned ?? 0}
                label="Pro days earned"
              />
            </section>

            <section className="pane p-5">
              <h2 className="text-sm font-bold text-foreground">How it works</h2>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                <li>
                  <span className="font-bold text-foreground">1.</span> Send your
                  link to a friend preparing for IELTS.
                </li>
                <li>
                  <span className="font-bold text-foreground">2.</span> They sign
                  up and get{" "}
                  <span className="font-bold text-foreground">
                    {INVITE_TRIAL_DAYS} days of Pro
                  </span>{" "}
                  straight away — full library and AI feedback.
                </li>
                <li>
                  <span className="font-bold text-foreground">3.</span> If they
                  upgrade, you get{" "}
                  <span className="font-bold text-foreground">
                    {INVITE_REWARD_DAYS} days of Pro
                  </span>{" "}
                  added to your account.
                </li>
              </ol>
              {data?.invitedBy && (
                <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-[11px] font-medium text-muted-foreground">
                  You joined with code{" "}
                  <span className="font-mono font-bold">{data.invitedBy.code}</span>.
                </p>
              )}
            </section>
          </>
        )}
      </PageShell>
    </div>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
}) {
  return (
    <div className="pane flex flex-col items-center gap-1 p-4 text-center">
      <span className="text-primary">{icon}</span>
      <span className="text-xl font-black tabular-nums text-foreground">{value}</span>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
    </div>
  );
}
