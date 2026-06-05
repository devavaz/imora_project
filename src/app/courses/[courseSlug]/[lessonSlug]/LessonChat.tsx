"use client";

import { useState, useRef, useEffect } from "react";
import {
  Robot,
  PaperPlaneRight,
  X,
  ChatCircleDots,
  CircleNotch,
  Student,
} from "@phosphor-icons/react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const SUGGESTIONS = [
  "Explain this concept simply",
  "Give me a practice question",
  "What are common mistakes here?",
];

export default function LessonChat({ lessonTitle }: { lessonTitle: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const addMockReply = (userMessage: string) => {
    setIsTyping(true);
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content:
            "This is a placeholder response. AI integration is coming soon — I'll be able to help you understand this lesson, solve practice problems, and explain tricky concepts!",
        },
      ]);
      setIsTyping(false);
    }, 1200);
  };

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    addMockReply(text);

    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="mt-10 flex w-full items-center gap-3 rounded-2xl border border-border bg-surface/50 px-5 py-4 text-left transition-all hover:border-primary/30 hover:bg-primary/5"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <ChatCircleDots size={22} weight="duotone" className="text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">
            Have a question about this lesson?
          </p>
          <p className="text-xs text-muted mt-0.5">
            Ask the AI tutor for help understanding concepts
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
          Ask AI
        </span>
      </button>
    );
  }

  return (
    <div className="mt-10 overflow-hidden rounded-2xl border border-border bg-surface/30">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Robot size={18} weight="duotone" className="text-primary" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">AI Tutor</p>
            <p className="text-[11px] text-muted">{lessonTitle}</p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
        >
          <X size={16} weight="bold" />
        </button>
      </div>

      {/* Messages */}
      <div className="max-h-[400px] min-h-[200px] overflow-y-auto px-5 py-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 mb-4">
              <Student size={28} weight="duotone" className="text-primary" />
            </div>
            <p className="text-sm font-bold text-foreground mb-1">
              Ask anything about this lesson
            </p>
            <p className="text-xs text-muted mb-5 max-w-[280px]">
              I can explain concepts, walk through examples, or help you
              practice
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setInput(s);
                    inputRef.current?.focus();
                  }}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-primary/30 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    msg.role === "assistant"
                      ? "bg-primary/10"
                      : "bg-blue/10"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <Robot size={14} weight="duotone" className="text-primary" />
                  ) : (
                    <Student size={14} weight="duotone" className="text-blue" />
                  )}
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed ${
                    msg.role === "assistant"
                      ? "bg-surface text-foreground rounded-tl-md"
                      : "bg-primary/10 text-foreground rounded-tr-md"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Robot size={14} weight="duotone" className="text-primary" />
                </div>
                <div className="rounded-2xl rounded-tl-md bg-surface px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <CircleNotch
                      size={14}
                      weight="bold"
                      className="animate-spin text-primary"
                    />
                    <span className="text-xs text-muted">Thinking...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-border px-4 py-3">
        <div className="flex items-end gap-2 rounded-xl border border-border bg-background px-3 py-2 focus-within:border-primary/40">
          <textarea
            ref={inputRef}
            value={input}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            placeholder="Ask about this lesson..."
            rows={1}
            className="max-h-[120px] min-h-[24px] flex-1 resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted/60"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-all hover:bg-primary-hover disabled:opacity-30 disabled:hover:bg-primary"
          >
            <PaperPlaneRight size={16} weight="fill" />
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-muted/50">
          AI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
