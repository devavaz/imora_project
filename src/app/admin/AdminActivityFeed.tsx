"use client";

import React, { useState, useEffect } from "react";
import { Pulse, Funnel, Clock, Medal, CheckCircle } from "@phosphor-icons/react";

interface UserProfile {
  displayName?: string;
  email?: string;
}

interface PracticeSession {
  id: string;
  user_id: string;
  mode: string;
  topic: string;
  total_questions: number;
  correct_count: number;
  xp_earned: number;
  time_spent_seconds: number;
  completed_at: string;
  module?: string;
  source?: string;
  activity_type?: string;
  skill?: string;
  user: UserProfile;
}

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export default function AdminActivityFeed() {
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    async function fetchActivity() {
      try {
        setLoading(true);
        const res = await fetch("/api/admin/activity");
        if (!res.ok) throw new Error("Failed to fetch activity");
        const data = await res.json();
        setSessions(data.sessions || []);
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError("An unknown error occurred");
        }
      } finally {
        setLoading(false);
      }
    }
    fetchActivity();
  }, []);

  const filteredSessions = sessions.filter((s) => {
    if (filter === "all") return true;
    const mod = s.module || s.mode;
    if (filter === "drills") return mod === "drill";
    return mod === filter;
  });

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border/50 px-4 py-3 bg-muted/10 gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Pulse size={16} className="text-emerald-500" weight="fill" />
          <span className="text-xs font-bold text-foreground">Live User Activity</span>
          <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 px-2.5 py-0.5 rounded-full font-black">
            {filteredSessions.length} sessions
          </span>
        </div>

        <div className="flex items-center gap-1 select-none">
          <Funnel size={13} className="text-muted-foreground mr-1" />
          {[
            { id: "all", label: "All" },
            { id: "reading", label: "Reading" },
            { id: "listening", label: "Listening" },
            { id: "drills", label: "Drills" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`text-[10px] font-bold px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                filter === f.id
                  ? "bg-foreground text-white border-foreground"
                  : "bg-white text-muted-foreground border-border hover:bg-secondary/40"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="px-5 py-12 text-center text-xs text-muted-foreground animate-pulse">Loading activity feed...</div>
      ) : error ? (
        <div className="px-5 py-12 text-center text-xs text-red-500">{error}</div>
      ) : filteredSessions.length === 0 ? (
        <p className="px-5 py-12 text-center text-xs text-muted-foreground">No recent activity found.</p>
      ) : (
        <div className="divide-y divide-border/40">
          {filteredSessions.map((s) => (
            <div key={s.id} className="flex items-start gap-4 px-4 py-3 hover:bg-muted/10 transition-colors">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-foreground">{s.user?.displayName || "Unknown User"}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">{s.user?.email || "No email"}</span>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-700/10 uppercase tracking-wider">
                    {s.module || s.mode}
                  </span>
                  <span className="text-xs text-foreground font-medium truncate max-w-md">
                    {s.topic || s.source || s.activity_type || "Practice Session"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-6 shrink-0">
                <div className="flex flex-col items-end gap-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <CheckCircle size={14} className="text-emerald-500" weight="fill" />
                    {s.correct_count} / {s.total_questions}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-amber-600 font-bold font-mono bg-amber-50 px-1.5 rounded">
                    <Medal size={12} weight="fill" />
                    +{s.xp_earned} XP
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 w-20">
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-mono">
                    <Clock size={12} />
                    {formatDuration(s.time_spent_seconds)}
                  </div>
                  <span className="font-mono text-[9px] text-muted-foreground/60">{timeAgo(s.completed_at)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
