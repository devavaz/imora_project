"use client";

import React from "react";
import { PlayCircle } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";

export default function VideosClient() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <div className="min-h-[calc(100vh-80px)] flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Subtle background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center max-w-lg text-center space-y-6">
        <div className="h-20 w-20 bg-white rounded-2xl shadow-sm border border-border/60 flex items-center justify-center relative">
          <PlayCircle size={40} weight="fill" className="text-indigo-600" />
          <div className="absolute -top-2 -right-2 flex h-6 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 shadow-sm">
            <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-700">New</span>
          </div>
        </div>
        
        <div className="space-y-3">
          <h1 className="text-4xl font-black tracking-tight text-foreground font-sans">
            Video Masterclass
          </h1>
          <p className="text-base text-muted-foreground leading-relaxed px-4">
            We are completely rebuilding the video experience to bring you world-class IELTS strategies in a distraction-free environment. 
          </p>
        </div>

        <div className="pt-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-foreground shadow-3xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            Coming Soon
          </span>
        </div>
      </div>
    </div>
    </div>
  );
}
