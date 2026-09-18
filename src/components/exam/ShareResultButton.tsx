"use client";

/**
 * The share control on the score report.
 *
 * Two presses, not one. The first mints the card; the second sends it. That
 * second step is not ceremony — it is the only moment the learner can see
 * *what is about to be published under their name*, and a one-press "Share"
 * that posts a named card straight into the OS share sheet is a privacy
 * decision made for somebody. So the sheet shows the link and the name toggle
 * before anything leaves.
 *
 * **Telegram, and one fallback.** Telegram is the primary for the reason
 * `/invite` settled on: this link is sent on Telegram in Uzbekistan, and a
 * bare "copied to clipboard" leaves the reader to go and find the chat
 * themselves, which is where most of them stop. The second button is the OS
 * share sheet where the browser has one and Copy where it does not — never
 * both, because the OS sheet already contains Copy. Three buttons all meaning
 * "send this link" is a choice the reader has to make before they can act.
 *
 * **The panel is the report's own form, not a card.** One button height, the
 * report's dark primary rather than the green slab — `.btn-solid` sets
 * `min-height: 46px` and draws a 4px depth edge, so next to two 36px outline
 * buttons it sat proud of the row and read as a different product.
 *
 * **The name toggle re-mints.** Turning it on or off after the link exists
 * would otherwise leave the published card disagreeing with the switch the
 * learner is looking at. Flipping it deletes the card and mints a new one, so
 * the URL changes — which is correct: the old link published a different
 * thing, and a link that was already sent should not silently acquire a name.
 */

import { useState } from "react";
import {
  CheckCircle,
  Copy,
  PaperPlaneTilt,
  ShareNetwork,
  Spinner,
  Trash,
} from "@phosphor-icons/react";

import { toast } from "@/lib/toast";
import { track } from "@/lib/analytics/client";
import type { SharedResultLink } from "@/lib/share/types";

/**
 * The message that travels beside the link.
 *
 * Uzbek, following `/invite`'s `SHARE_TEXT`: the page the link lands on is
 * English like the rest of the product, but this string is a message the
 * learner sends to their own friends, not a surface we author. Keeping it in
 * the language the chat is actually in is what makes it read as theirs.
 */
const SHARE_TEXT = "IELTS natijam — Imora'da mashq qilyapman:";

/** The panel's second button — same height and radius as the primary. */
const SECONDARY =
  "inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-4 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-surface";

function telegramShareUrl(url: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(SHARE_TEXT)}`;
}

export type ShareResultButtonProps = {
  /** `module:source:activityType`, as `/api/exams/submit` minted it. */
  sessionKey: string | null;
  moduleLabel: string;
  testLabel: string;
  /** Styling for the button on the report's action strip. */
  className?: string;
};

export function ShareResultButton({
  sessionKey,
  moduleLabel,
  testLabel,
  className,
}: ShareResultButtonProps) {
  const [link, setLink] = useState<SharedResultLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [withName, setWithName] = useState(true);
  const [copied, setCopied] = useState(false);

  // A paper that was never submitted to the server has no session key, and so
  // nothing the server can vouch for. The button simply is not offered.
  if (!sessionKey) return null;

  async function mint(named: boolean): Promise<SharedResultLink | null> {
    const res = await fetch("/api/share/result", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionKey, moduleLabel, testLabel, withName: named }),
    });
    if (!res.ok) return null;
    return (await res.json()) as SharedResultLink;
  }

  async function revoke(token: string): Promise<void> {
    await fetch(`/api/share/result?token=${encodeURIComponent(token)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
  }

  async function onCreate() {
    if (busy) return;
    setBusy(true);
    try {
      const created = await mint(withName);
      if (!created) {
        toast("Could not create a share link for this paper.");
        return;
      }
      setLink(created);
    } catch {
      toast("Could not create a share link. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  /** Flipping the name re-mints, so the card always matches the switch. */
  async function onToggleName(next: boolean) {
    if (busy || !link) {
      setWithName(next);
      return;
    }
    setBusy(true);
    try {
      await revoke(link.token);
      const created = await mint(next);
      if (!created) {
        toast("Could not update the link.");
        setLink(null);
        return;
      }
      setWithName(next);
      setLink(created);
    } catch {
      toast("Could not update the link.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!link || busy) return;
    setBusy(true);
    try {
      await revoke(link.token);
      setLink(null);
      toast("Share link removed.");
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      track("invite_shared", { method: "result_card_copy" });
    } catch {
      toast("Could not copy. Long-press the link to copy it.");
    }
  }

  function onTelegram() {
    if (!link) return;
    track("invite_shared", { method: "result_card_telegram" });
    window.open(telegramShareUrl(link.url), "_blank", "noopener,noreferrer");
  }

  async function onNativeShare() {
    if (!link) return;
    try {
      await navigator.share({ title: "Imora", text: SHARE_TEXT, url: link.url });
      track("invite_shared", { method: "result_card_native" });
    } catch {
      // The user dismissed the sheet. Not an error.
    }
  }

  if (!link) {
    return (
      <button type="button" onClick={onCreate} disabled={busy} className={className}>
        {busy ? (
          <Spinner className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ShareNetwork className="h-3.5 w-3.5" />
        )}
        Share result
      </button>
    );
  }

  // The OS sheet where there is one, Copy where there is not. Never both:
  // every share sheet already offers Copy, so the pair is one button doing
  // two jobs rather than two buttons doing one.
  const hasNativeShare = typeof navigator !== "undefined" && Boolean(navigator.share);

  return (
    <div className="w-full rounded-md border border-border bg-white p-3 text-left">
      <p className="text-[11px] text-muted">This link is live. Anyone with it can open the card.</p>

      <div className="mt-2 flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5">
        <span className="min-w-0 flex-1 truncate text-[12px] text-foreground" title={link.url}>
          {link.url}
        </span>
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="shrink-0 text-muted transition-colors hover:text-foreground"
          title="Delete this link"
          aria-label="Delete this link"
        >
          <Trash className="h-3.5 w-3.5" />
        </button>
      </div>

      <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-muted">
        <input
          type="checkbox"
          checked={withName}
          disabled={busy}
          onChange={(e) => void onToggleName(e.target.checked)}
          className="h-3.5 w-3.5 accent-[color:var(--brand-primary)]"
        />
        Show my first name
      </label>

      {/* One row, one button height. The primary is the report's own dark
          button, the same control the sheet uses for "Practise …". */}
      <div className="mt-3 flex gap-2 border-t border-border pt-3">
        <button
          type="button"
          onClick={onTelegram}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-foreground px-4 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-85"
        >
          <PaperPlaneTilt className="h-3.5 w-3.5" />
          Telegram
        </button>
        {hasNativeShare ? (
          <button
            type="button"
            onClick={() => void onNativeShare()}
            className={SECONDARY}
          >
            <ShareNetwork className="h-3.5 w-3.5" />
            Share
          </button>
        ) : (
          <button type="button" onClick={onCopy} className={SECONDARY}>
            {copied ? (
              <CheckCircle className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy link"}
          </button>
        )}
      </div>
    </div>
  );
}
