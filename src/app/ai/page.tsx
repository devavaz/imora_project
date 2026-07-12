"use client";

import { useState, useRef, useEffect } from "react";
import Navbar from "@/components/Navbar";
import {
  ChatCircle,
  PaperPlaneTilt,
  Sparkle,
  ArrowRight,
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
  Trash,
  ClockCounterClockwise,
  Plus,
  X,
} from "@phosphor-icons/react";

type Message = {
  role: "user" | "ai";
  content: string;
};

type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: string;
};

const SUGGESTIONS = [
  { text: "How can I improve my IELTS Speaking from 6 to 7?", icon: Microphone, tint: "text-emerald-500", bg: "bg-emerald-50" },
  { text: "Explain the differences between Writing Task 1 & 2.", icon: PencilLine, tint: "text-coral", bg: "bg-coral/5" },
  { text: "Give me some key tips for IELTS Reading Matching Headings.", icon: BookOpen, tint: "text-blue-500", bg: "bg-blue-50" },
  { text: "What is the format of the IELTS Listening section?", icon: Headphones, tint: "text-violet-500", bg: "bg-violet-50" },
];

const INITIAL_GREETING = "Hello! I'm Get9 AI, your personal IELTS tutor. How can I help you prepare for your exam today? Feel free to ask about writing task feedback, speaking tips, grammar rules, or any practice questions you find challenging!";

export default function AskAiPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: "ai", content: INITIAL_GREETING }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load conversations from LocalStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("get9.ai.conversations") || localStorage.getItem("imora.ai.conversations");
        if (stored) {
          const parsed = JSON.parse(stored) as Conversation[];
          setConversations(parsed.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
        }
      } catch (e) {
        console.error("Failed to load conversations from localStorage:", e);
      }
    }
  }, []);

  const saveConversation = (id: string, updatedMessages: Message[]) => {
    try {
      const stored = localStorage.getItem("get9.ai.conversations");
      const list: Conversation[] = stored ? JSON.parse(stored) : [];
      
      const existingIdx = list.findIndex((c) => c.id === id);
      const now = new Date().toISOString();
      
      if (existingIdx > -1) {
        list[existingIdx].messages = updatedMessages;
        list[existingIdx].updatedAt = now;
      } else {
        const firstUserMsg = updatedMessages.find((m) => m.role === "user")?.content || "New Conversation";
        const title = firstUserMsg.length > 30 ? firstUserMsg.substring(0, 30) + "..." : firstUserMsg;
        list.push({
          id,
          title,
          messages: updatedMessages,
          updatedAt: now
        });
      }
      
      localStorage.setItem("get9.ai.conversations", JSON.stringify(list));
      setConversations(list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
    } catch (e) {
      console.error("Failed to save conversation to localStorage:", e);
    }
  };

  const handleSend = async (textToSend?: string) => {
    const messageText = textToSend || input;
    if (!messageText.trim() || loading) return;

    if (!textToSend) setInput("");

    let currentId = conversationId;
    if (!currentId) {
      currentId = "conv_" + Date.now();
      setConversationId(currentId);
    }

    const updatedMessages = [...messages, { role: "user", content: messageText.trim() } as Message];
    setMessages(updatedMessages);
    saveConversation(currentId, updatedMessages);
    setLoading(true);

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to get AI response.");
      }

      const data = await res.json();
      const newMessages = [...updatedMessages, { role: "ai", content: data.text } as Message];
      setMessages(newMessages);
      saveConversation(currentId, newMessages);
    } catch (e) {
      const msg = (e as Error).message;
      const newMessages = [
        ...updatedMessages,
        { role: "ai", content: `Sorry, I ran into an error: ${msg}. Please try again.` } as Message
      ];
      setMessages(newMessages);
      saveConversation(currentId, newMessages);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectConversation = (conv: Conversation) => {
    setConversationId(conv.id);
    setMessages(conv.messages);
  };

  const handleDeleteConversation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this conversation?")) {
      try {
        const stored = localStorage.getItem("get9.ai.conversations");
        const list: Conversation[] = stored ? JSON.parse(stored) : [];
        const filtered = list.filter((c) => c.id !== id);
        localStorage.setItem("get9.ai.conversations", JSON.stringify(filtered));
        setConversations(filtered.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
        
        if (conversationId === id) {
          setConversationId(null);
          setMessages([{ role: "ai", content: INITIAL_GREETING }]);
        }
      } catch (err) {
        console.error("Failed to delete conversation:", err);
      }
    }
  };

  const handleNewChat = () => {
    setConversationId(null);
    setMessages([{ role: "ai", content: INITIAL_GREETING }]);
  };

  // Escape first so model/user text cannot inject HTML/script, then apply
  // lightweight markdown (bold / italic / list bullets only).
  const formatMessageContent = (text: string) => {
    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    return text
      .split("\n")
      .map((line) => {
        let formatted = escapeHtml(line);
        formatted = formatted.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
        formatted = formatted.replace(/\*(.*?)\*/g, "<em>$1</em>");

        if (formatted.trim().startsWith("- ")) {
          return `<li class="ml-5 list-disc pl-0.5 py-0.5 text-sm">${formatted.trim().substring(2)}</li>`;
        }
        if (formatted.trim().startsWith("* ")) {
          return `<li class="ml-5 list-disc pl-0.5 py-0.5 text-sm">${formatted.trim().substring(2)}</li>`;
        }
        return formatted
          ? `<p class="mb-2 text-sm leading-relaxed">${formatted}</p>`
          : `<div class="h-2"></div>`;
      })
      .join("");
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-4xl flex flex-col p-6 md:p-8 chat-page-main overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between pb-4 border-b border-border/50 max-[900px]:px-5">
          <div>

            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Ask Get9 AI</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">Chat with an expert IELTS tutor trained on writing, speaking, and test structures.</p>
          </div>
          <div className="flex items-center gap-2">
            {/* History Toggle Button */}
            <button
              onClick={() => setShowHistory(true)}
              className={`flex h-9 px-3 items-center gap-1.5 rounded-xl border border-border bg-white text-xs font-bold transition-all hover:bg-slate-50 text-muted hover:text-foreground`}
              title="View Conversation History"
            >
              <ClockCounterClockwise size={16} weight="duotone" />
              <span>History</span>
            </button>
            
            {/* New Chat Button */}
            <button
              onClick={handleNewChat}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-white text-muted hover:text-foreground hover:bg-slate-50 transition-all"
              title="Start a new chat"
            >
              <Plus size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* Main Chat Frame */}
        <div className="flex-1 flex flex-col mt-5 rounded-2xl border border-border/80 bg-white shadow-sm chat-frame-card overflow-hidden min-h-0">
          
          {/* Chat window panel */}
          <div className="flex-1 flex flex-col min-w-0">
            
            {/* Chat active status bar */}
            <div className="shrink-0 bg-slate-50/60 border-b border-border/50 px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="relative flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Sparkle size={14} weight="fill" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 border border-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground">Get9 AI Tutor</p>
                  <p className="text-[10px] text-muted-foreground">Always active to guide you</p>
                </div>
              </div>
            </div>

            {/* Conversation history area */}
            <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4 [scrollbar-width:thin]">
              {messages.map((m, idx) => {
                const isAi = m.role === "ai";
                return (
                  <div key={idx} className={`flex gap-3 ${isAi ? "justify-start" : "justify-end"}`}>
                    {isAi && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary text-xs font-bold">
                        AI
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] px-4 py-3 rounded-2xl text-sm ${
                        isAi
                          ? "bg-slate-50 border border-border/50 text-foreground rounded-tl-sm"
                          : "bg-primary text-white rounded-tr-sm"
                      }`}
                    >
                      <div
                        dangerouslySetInnerHTML={{ __html: formatMessageContent(m.content) }}
                        className="break-words"
                      />
                    </div>
                  </div>
                );
              })}

              {/* AI Typing loading bubble */}
              {loading && (
                <div className="flex gap-3 justify-start">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary text-xs font-bold">
                    AI
                  </div>
                  <div className="max-w-[82%] px-4 py-3 rounded-2xl bg-slate-50 border border-border/50 text-foreground rounded-tl-sm">
                    <div className="flex items-center gap-1.5 py-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>

            {/* Prompt Suggestions Grid (Shows when chat is in its initial state) */}
            {messages.length === 1 && !loading && (
              <div className="shrink-0 p-5 border-t border-border/40 bg-slate-50/20">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Suggested topics</p>
                <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                  {SUGGESTIONS.map((s) => {
                    const Icon = s.icon;
                    return (
                      <button
                        key={s.text}
                        type="button"
                        onClick={() => handleSend(s.text)}
                        className="flex items-start gap-3 rounded-xl border border-border bg-white p-3 text-left transition-all hover:border-foreground/20 hover:shadow-[0_2px_8px_rgba(0,0,0,0.03)] active:scale-[0.99]"
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${s.bg} ${s.tint}`}>
                          <Icon size={14} weight="duotone" />
                        </div>
                        <div className="flex-1 min-w-0 pr-1">
                          <p className="text-xs font-semibold text-foreground leading-normal line-clamp-2">{s.text}</p>
                        </div>
                        <ArrowRight size={12} className="text-muted-foreground/50 shrink-0 self-center" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bottom input area */}
             <div className="shrink-0 border-t border-border p-4 bg-white chat-input-area">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a question or explain what you're stuck on..."
                  disabled={loading}
                  className="flex-1 rounded-xl border border-border bg-slate-50/50 px-4 py-3 text-sm focus:border-primary/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all placeholder:text-muted-foreground/60"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition-all hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Send message"
                >
                  <PaperPlaneTilt size={16} weight="fill" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-foreground/30 backdrop-blur-[2px] animate-[fadeIn_0.2s_ease-out]"
            onClick={() => setShowHistory(false)}
          />
          
          {/* Modal Card */}
          <div className="relative z-10 w-full max-w-[440px] rounded-2xl border border-border bg-white shadow-[0_24px_60px_rgba(0,0,0,0.15)] overflow-hidden animate-[slideUp_0.25s_ease-out]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4 bg-slate-50">
              <div>
                <h3 className="text-[15px] font-bold text-foreground">Chat History</h3>
                <p className="text-[11px] text-muted">Review or load your past conversations.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* List Area */}
            <div className="max-h-[320px] overflow-y-auto p-4 space-y-2 [scrollbar-width:thin]">
              {conversations.length > 0 ? (
                conversations.map((c) => {
                  const isActive = c.id === conversationId;
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        handleSelectConversation(c);
                        setShowHistory(false);
                      }}
                      className={`group flex items-center justify-between w-full rounded-xl p-3 text-left cursor-pointer transition-all border ${
                        isActive
                          ? "bg-primary/5 text-primary border-primary/30 font-bold"
                          : "border-border bg-white text-foreground/80 hover:bg-slate-50 hover:text-foreground hover:border-foreground/15"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <ChatCircle size={15} weight={isActive ? "fill" : "duotone"} className={isActive ? "text-primary" : "text-muted-foreground/60"} />
                        <span className="text-xs truncate">{c.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteConversation(c.id, e)}
                        className="text-muted-foreground/50 hover:text-coral transition-all p-1"
                        title="Delete conversation"
                      >
                        <Trash size={14} weight="bold" />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-10">
                  <p className="text-xs text-muted-foreground">No past chats yet.</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border p-4 bg-slate-50/50 flex justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  handleNewChat();
                  setShowHistory(false);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-white px-4 py-2.5 text-xs font-bold text-primary hover:bg-primary/5 transition-all"
              >
                <Plus size={12} weight="bold" />
                New Chat
              </button>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="rounded-xl border border-border bg-white px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-slate-50 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
