"use client";

// Copy-paste helper for generating listening drills via the Gemini/Claude CLI.
// Builds the exact prompt line (pointing at scripts/tts/AGENT.md, with a fixed
// save path so the id is deterministic) plus the matching render command — so
// the owner just clicks Copy → pastes. Batch buttons copy 4 prompts + their 4
// render commands together.

import { useState } from "react";
import { Copy, Check, Headphones, Terminal, Stack } from "@phosphor-icons/react";

const PRESETS = [
  "gym membership enquiry",
  "booking a holiday cottage",
  "hiring a car",
  "reporting lost property at a station",
  "joining a sports centre",
  "ordering a taxi service",
  "registering for an evening class",
  "a complaint about a hotel booking",
  "booking a table at a restaurant",
  "enrolling a child in a summer camp",
  "opening a bank account",
  "arranging home insurance",
  "booking a guided city tour",
  "renting a flat through an agency",
  "signing up for a library membership",
  "booking a dental appointment",
];

const BATCH = 4;

function slugId(topic: string): string {
  const s = topic
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `s1-${s || "drill"}`;
}

function buildPrompt(topic: string): string {
  const t = topic.trim() || "an everyday transactional scenario";
  return `read scripts/tts/AGENT.md, then generate one realistic Section 1 listening drill about ${t}, and save it as src/data/tts/scripts/${slugId(topic)}.json`;
}

function renderCmd(topic: string): string {
  return `npm run tts:synth -- --script=${slugId(topic)}`;
}

// 4 prompts followed by their 4 render commands, ready to paste in one go.
function batchText(topics: string[]): string {
  return `${topics.map(buildPrompt).join("\n")}\n\n${topics.map(renderCmd).join("\n")}`;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export default function ListeningPromptCard() {
  const [topic, setTopic] = useState("gym membership enquiry");
  const [copied, setCopied] = useState<string | null>(null);
  const batches = chunk(PRESETS, BATCH);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {}
      ta.remove();
    }
    setCopied(key);
    window.setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
        <span className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Headphones size={15} weight="duotone" className="text-violet-500" />
          Listening drill generator
        </span>
        <span className="text-[11px] text-muted-foreground">Gemini / Claude CLI · run in repo root</span>
      </div>

      <div className="space-y-4 p-5">
        {/* Step 1 — topic */}
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">1 · Pick a topic</p>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. hiring a car"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-violet-400/60 focus:ring-2 focus:ring-violet-400/10"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setTopic(p)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  topic === p
                    ? "border-violet-400/50 bg-violet-50 text-violet-700"
                    : "border-border bg-background text-muted-foreground hover:border-foreground/20 hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2 — the prompt */}
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            2 · Copy this into the CLI
          </p>
          <div className="flex items-stretch gap-2">
            <code className="flex-1 break-words rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-[12px] leading-relaxed text-foreground">
              {buildPrompt(topic)}
            </code>
            <button
              type="button"
              onClick={() => copy(buildPrompt(topic), "prompt")}
              className="flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-foreground px-3.5 py-2.5 text-xs font-bold text-white transition-all hover:opacity-90 active:scale-[0.97]"
            >
              {copied === "prompt" ? <Check size={14} weight="bold" /> : <Copy size={14} weight="bold" />}
              {copied === "prompt" ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {/* Step 3 — render */}
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            3 · Render the audio
          </p>
          <div className="flex items-stretch gap-2">
            <code className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-[12px] text-foreground">
              <Terminal size={13} weight="duotone" className="shrink-0 text-muted-foreground" />
              {renderCmd(topic)}
            </code>
            <button
              type="button"
              onClick={() => copy(renderCmd(topic), "render")}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs font-bold text-foreground transition-all hover:bg-secondary active:scale-[0.97]"
            >
              {copied === "render" ? <Check size={14} weight="bold" className="text-primary" /> : <Copy size={14} weight="bold" />}
              {copied === "render" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Renders the audio, uploads to R2, and wires the drill in automatically.
          </p>
        </div>

        {/* Batch — 4 at a time, prompts + render together */}
        <div className="rounded-xl border border-violet-200/60 bg-violet-50/40 p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-700">
            <Stack size={13} weight="duotone" />
            Batch · copy 4 prompts + their render commands together
          </p>
          <div className="flex flex-wrap gap-2">
            {batches.map((group, i) => {
              const start = i * BATCH + 1;
              const end = i * BATCH + group.length;
              const key = `batch-${i}`;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => copy(batchText(group), key)}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-bold text-white transition-all hover:bg-violet-700 active:scale-[0.97]"
                >
                  {copied === key ? <Check size={13} weight="bold" /> : <Copy size={13} weight="bold" />}
                  {copied === key ? "Copied" : `${start}–${end}`}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-violet-700/70">
            Paste the 4 prompts into the CLI to generate them, then run the 4 render commands.
          </p>
        </div>
      </div>
    </div>
  );
}
