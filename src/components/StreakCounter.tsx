"use client";

// Streak number + flame that celebrate on demand. Bump `celebrate` (a nonce)
// to fire the pop: the number overshoots and settles, the flame flares, a ring
// expands out of it and embers drift up. The count-up itself is AnimatedNumber.
//
// Deliberately trigger-driven rather than watching `value`: the streak also
// changes on plain data loads, and only a *claim* deserves the fanfare.
//
// Motion runs through the Web Animations API rather than CSS classes so a
// second claim restarts it cleanly without a state toggle or a key remount
// (a remount would reset AnimatedNumber's count-up mid-flight).

import { useEffect, useRef } from "react";
import { Flame } from "@phosphor-icons/react";
import AnimatedNumber from "@/components/AnimatedNumber";

// Fixed spread so embers look scattered but never land in the same place twice.
const EMBERS = [
  { dx: -22, dy: -34, delay: 0, size: 5 },
  { dx: 16, dy: -40, delay: 60, size: 4 },
  { dx: -8, dy: -46, delay: 110, size: 6 },
  { dx: 26, dy: -26, delay: 40, size: 3 },
  { dx: -30, dy: -18, delay: 150, size: 4 },
  { dx: 6, dy: -52, delay: 200, size: 3 },
];

type Props = {
  value: number;
  /** Increment to fire the celebration. 0 = never celebrated yet. */
  celebrate?: number;
  /** Classes for the number itself. */
  className?: string;
  iconSize?: number;
  iconClassName?: string;
  /** Layout of the number + flame pair. */
  wrapperClassName?: string;
};

export default function StreakCounter({
  value,
  celebrate = 0,
  className,
  iconSize = 24,
  iconClassName,
  wrapperClassName = "flex items-baseline gap-1.5",
}: Props) {
  const numRef = useRef<HTMLSpanElement>(null);
  const flameRef = useRef<HTMLSpanElement>(null);
  const fxRef = useRef<HTMLSpanElement>(null);
  const seen = useRef(celebrate);

  useEffect(() => {
    if (celebrate === seen.current) return;
    seen.current = celebrate;
    if (!celebrate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Overshoot, undershoot, settle — the double beat is what reads as "reward"
    // rather than "the value changed".
    numRef.current?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.55)", offset: 0.28 },
        { transform: "scale(1.12)", offset: 0.48 },
        { transform: "scale(1.3)", offset: 0.68 },
        { transform: "scale(1)" },
      ],
      { duration: 750, easing: "ease-out" },
    );

    flameRef.current?.animate(
      [
        { transform: "scale(1) rotate(0deg)", filter: "none" },
        {
          transform: "scale(1.42) rotate(-9deg)",
          filter: "brightness(1.35) drop-shadow(0 0 12px rgba(251,146,60,0.9))",
          offset: 0.25,
        },
        {
          transform: "scale(1.14) rotate(7deg)",
          filter: "brightness(1.18) drop-shadow(0 0 7px rgba(251,146,60,0.55))",
          offset: 0.55,
        },
        { transform: "scale(1) rotate(0deg)", filter: "none" },
      ],
      { duration: 800, easing: "ease-out" },
    );

    const fx = fxRef.current;
    fx?.querySelector<HTMLElement>("[data-ring]")?.animate(
      [
        { transform: "scale(0.45)", opacity: 0.5 },
        { transform: "scale(2.6)", opacity: 0 },
      ],
      { duration: 700, easing: "ease-out" },
    );
    fx?.querySelectorAll<HTMLElement>("[data-ember]").forEach((el, i) => {
      const e = EMBERS[i];
      el.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${e.dx}px, ${e.dy}px) scale(0.15)`, opacity: 0 },
        ],
        { duration: 900, delay: e.delay, easing: "ease-out" },
      );
    });
  }, [celebrate]);

  return (
    <span className={`relative ${wrapperClassName}`}>
      <span className={`inline-block origin-bottom will-change-transform ${className ?? ""}`} ref={numRef}>
        <AnimatedNumber value={value} duration={700} />
      </span>

      <span className="relative inline-flex">
        <span ref={flameRef} className="inline-flex will-change-transform">
          <Flame size={iconSize} weight="fill" className={iconClassName} />
        </span>

        {/* Particles sit at opacity 0 until the effect animates them. */}
        <span ref={fxRef} aria-hidden className="pointer-events-none absolute inset-0">
          <span data-ring className="absolute inset-0 rounded-full bg-amber-400/40 opacity-0" />
          {EMBERS.map((e, i) => (
            <span
              key={i}
              data-ember
              className="absolute left-1/2 top-1/2 rounded-full bg-amber-400 opacity-0"
              style={{ width: e.size, height: e.size }}
            />
          ))}
        </span>
      </span>
    </span>
  );
}
