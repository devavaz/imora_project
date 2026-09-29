"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * One face per learner, shared by the field chart and the standing strip so a
 * learner never appears as two different people on the same screen.
 *
 * The account's Auth photo when it has one, otherwise their initials on a
 * tint picked deterministically from the id. Initials replaced the DiceBear
 * `notionists` doodles: a generated face has to guess hair, beard and build,
 * and it guessed the wrong gender for real learners. Letters carry no guess.
 */

/* The app's skill-surface tints, each with a readable ink. `html` for an
   element, `svg` for the chart's dots, which paint with fill. */
const TINTS = [
  {
    html: "bg-[#e9f9f0] text-[#2f7a3f] dark:bg-[#1c3a29] dark:text-[#8fd6a3]",
    bg: "fill-[#e9f9f0] dark:fill-[#1c3a29]",
    ink: "fill-[#2f7a3f] dark:fill-[#8fd6a3]",
  },
  {
    html: "bg-[#eaf3fb] text-[#2f6aa3] dark:bg-[#1c2f45] dark:text-[#93c0ea]",
    bg: "fill-[#eaf3fb] dark:fill-[#1c2f45]",
    ink: "fill-[#2f6aa3] dark:fill-[#93c0ea]",
  },
  {
    html: "bg-[#fef3e2] text-[#9a6210] dark:bg-[#3d2e17] dark:text-[#f0c27a]",
    bg: "fill-[#fef3e2] dark:fill-[#3d2e17]",
    ink: "fill-[#9a6210] dark:fill-[#f0c27a]",
  },
  {
    html: "bg-[#f2edfe] text-[#6b4bc4] dark:bg-[#2e2548] dark:text-[#bca8f5]",
    bg: "fill-[#f2edfe] dark:fill-[#2e2548]",
    ink: "fill-[#6b4bc4] dark:fill-[#bca8f5]",
  },
  {
    html: "bg-[#ffeceb] text-[#b0433b] dark:bg-[#43221f] dark:text-[#f3a49d]",
    bg: "fill-[#ffeceb] dark:fill-[#43221f]",
    ink: "fill-[#b0433b] dark:fill-[#f3a49d]",
  },
];

export function tintFor(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TINTS[(h >>> 0) % TINTS.length];
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

interface AvatarProps {
  id: string;
  name: string;
  photo?: string;
  /** Pixel size — the initials scale with it. */
  size: number;
  className?: string;
}

export default function Avatar({ id, name, photo, size, className }: AvatarProps) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };

  if (photo && !broken) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element -- a tiny auth photo; next/image adds nothing here */
      <img
        src={photo}
        alt=""
        style={style}
        onError={() => setBroken(true)}
        className={cn("shrink-0 rounded-full bg-surface object-cover", className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.round(size * 0.38) }}
      className={cn(
        "flex shrink-0 select-none items-center justify-center rounded-full font-black tracking-tight",
        tintFor(id || name).html,
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
