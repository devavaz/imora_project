"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { PaperPlaneRight, Quotes, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { previewReply, type ChatMessage } from "@/lib/admission/applications";
import type { UniRow } from "@/lib/admission/university-row";

import { CHIP, CHIP_OFF, CHIP_ON, RIGHT_SHEET, SHEET_BACKDROP } from "./parts";

const QUICK = ["Can you review my essay?", "Am I on time?", "Which scholarships fit me?"];

/**
 * The mentor, as a sheet from the right — one thread per university plus a
 * general one.
 *
 * A sheet rather than a column on the board: the board is the student's work
 * and deserves the full width, and the chat is something they step into and
 * out of. Same shape and motion as the panels on `/job` and `/majors`.
 *
 * **Preview only.** There is no mentor behind this yet: replies come from
 * `previewReply`, which gives general advice and never states a fact about a
 * university, and every mentor bubble is marked as a sample. Wiring a real
 * mentor means replacing the reply path in `send`, not this component.
 */
export function MentorSheet({
  open,
  onOpenChange,
  ...chat
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & ChatProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={SHEET_BACKDROP} />
        <Dialog.Popup className={cn(RIGHT_SHEET, "max-w-md")}>
          {open && <MentorChat {...chat} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ChatProps = {
  unis: readonly UniRow[];
  messages: readonly ChatMessage[];
  thread: string;
  onThread: (thread: string) => void;
  about: string | null;
  onClearAbout: () => void;
  onPost: (msg: Omit<ChatMessage, "id" | "at">) => void;
};

function MentorChat({ unis, messages, thread, onThread, about, onClearAbout, onPost }: ChatProps) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const uni = unis.find((u) => u.id === thread);
  const shown = messages.filter((m) => m.thread === thread);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [shown.length, typing, thread]);

  useEffect(() => {
    input.current?.focus();
  }, [about, thread]);

  const send = (raw: string) => {
    const body = raw.trim();
    if (!body) return;
    const forThread = thread;
    onPost({ thread: forThread, from: "me", text: body, about: about ?? undefined });
    setText("");
    onClearAbout();
    setTyping(forThread);
    const reply = previewReply(`${about ?? ""} ${body}`, uni?.name);
    /* Not cancelled on unmount: a reply still "typing" when the sheet closes
       should arrive anyway, and it writes to the store, not to this component. */
    window.setTimeout(() => {
      onPost({ thread: forThread, from: "mentor", text: reply });
      setTyping((t) => (t === forThread ? null : t));
    }, 1400);
  };

  const unread = (id: string) => {
    const last = messages.filter((m) => m.thread === id).at(-1);
    return last?.from === "mentor" && id !== thread;
  };

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border/60 px-5 py-4">
        <div className="relative">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-surface text-[14px] font-bold text-[#357F03] ring-1 ring-inset ring-brand-primary/30">
            M
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-brand-primary ring-2 ring-card" />
        </div>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-[15px] font-semibold leading-tight tracking-tight text-foreground">
            Your mentor
          </Dialog.Title>
          <Dialog.Description className="mt-0.5 text-[12px] text-muted-foreground">
            Essays, deadlines and which schools to keep
          </Dialog.Description>
        </div>
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200">
          Preview
        </span>
        <Dialog.Close
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
            FOCUS_RING,
          )}
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </Dialog.Close>
      </header>

      {/* Threads */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-border/60 px-4 py-2.5 [scrollbar-width:none]">
        <ThreadChip active={thread === "general"} unread={unread("general")} onClick={() => onThread("general")}>
          General
        </ThreadChip>
        {unis.map((u) => (
          <ThreadChip key={u.id} active={thread === u.id} unread={unread(u.id)} onClick={() => onThread(u.id)}>
            <FlagChip code={u.country} className="h-[9px] w-[14px] flex-none" />
            <span className="max-w-[120px] truncate">{u.name}</span>
          </ThreadChip>
        ))}
      </div>

      <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background/60 px-5 py-5">
        <Bubble from="mentor" sample={false}>
          {uni
            ? `This is our thread for ${uni.name}. Ask about anything on its checklist.`
            : "Hi! I'm here for your whole list: essays, deadlines, which schools to keep. What's on your mind?"}
        </Bubble>
        {shown.map((m) => (
          <Bubble key={m.id} from={m.from} about={m.about} sample={m.from === "mentor"}>
            {m.text}
          </Bubble>
        ))}
        {typing === thread && (
          <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-card px-3.5 py-3 ring-1 ring-inset ring-black/[0.06]">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="border-t border-border/60 bg-card px-4 pb-4 pt-3"
      >
        {shown.length === 0 && !about && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => send(q)} className={cn(CHIP, CHIP_OFF, "h-8")}>
                {q}
              </button>
            ))}
          </div>
        )}
        {about && (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-brand-surface px-2.5 py-1.5 text-[12px] text-[#357F03]">
            <Quotes weight="fill" className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">About: {about}</span>
            <button type="button" onClick={onClearAbout} className={cn("rounded p-0.5 hover:bg-white/60", FOCUS_RING)}>
              <X className="h-3 w-3" />
              <span className="sr-only">Remove</span>
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-1.5 pl-3.5 focus-within:border-brand-primary/50 focus-within:ring-2 focus-within:ring-brand-primary/20">
          <textarea
            ref={input}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            placeholder={uni ? `Message about ${uni.name}…` : "Message your mentor…"}
            className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[14px] text-foreground outline-none placeholder:text-muted-foreground/70 [field-sizing:content]"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-white shadow-sm shadow-brand-primary/30 transition active:scale-90 disabled:bg-secondary disabled:text-muted-foreground/50 disabled:shadow-none",
              FOCUS_RING,
            )}
          >
            <PaperPlaneRight weight="fill" className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </button>
        </div>
      </form>
    </>
  );
}

function ThreadChip({
  active,
  unread,
  onClick,
  children,
}: {
  active: boolean;
  unread: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className={cn(CHIP, "h-7 px-2.5", active ? CHIP_ON : CHIP_OFF)}>
      {children}
      {unread && <span className="h-1.5 w-1.5 rounded-full bg-brand-primary" aria-label="New reply" />}
    </button>
  );
}

function Bubble({
  from,
  about,
  sample,
  children,
}: {
  from: "me" | "mentor";
  about?: string;
  sample: boolean;
  children: ReactNode;
}) {
  const mine = from === "me";
  return (
    <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed duration-200 animate-in fade-in slide-in-from-bottom-1",
          mine
            ? "rounded-br-md bg-brand-surface text-foreground ring-1 ring-inset ring-brand-primary/25"
            : "rounded-bl-md bg-card text-foreground ring-1 ring-inset ring-black/[0.06]",
        )}
      >
        {about && (
          <span className="mb-1.5 block border-l-2 border-brand-primary pl-2 text-[11.5px] text-muted-foreground">
            {about}
          </span>
        )}
        {children}
      </div>
      {sample && <span className="mt-1 px-1 text-[10.5px] text-muted-foreground/70">Sample reply</span>}
    </div>
  );
}
