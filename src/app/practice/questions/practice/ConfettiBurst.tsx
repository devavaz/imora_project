"use client";

import { useState } from "react";

const CONFETTI_COLORS = ["#2ecc71", "#27ae60", "#a78bfa", "#60a5fa", "#fbbf24", "#f87171"];

export default function ConfettiBurst({ active }: { active: boolean }) {
  const [particles] = useState(() =>
    Array.from({ length: 14 }, (_, i) => ({
      id: i,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      x: Math.random() * 200 - 100,
      delay: Math.random() * 0.3,
      size: 6 + Math.random() * 6,
      shape: Math.random() > 0.5 ? "circle" : "square",
    })),
  );

  if (!active || particles.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl z-10">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute left-1/2 top-6"
          style={{
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            borderRadius: p.shape === "circle" ? "50%" : "2px",
            transform: `translateX(${p.x}px)`,
            animation: `confetti-fall 1.1s ease-out ${p.delay}s forwards`,
          }}
        />
      ))}
    </div>
  );
}
