import { cn } from "@/lib/utils";

type Props = {
  isPro?: boolean;
  className?: string;
  size?: "sm" | "md";
};

/** Student Pro chip only. Teacher partners live in get9partner — not this app. */
export function RoleBadge({ isPro, className, size = "md" }: Props) {
  if (!isPro) return null;

  const pad =
    size === "sm"
      ? "px-2 py-0.5 text-[9px]"
      : "px-2.5 py-1 text-[10px]";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 font-black uppercase tracking-wider text-white select-none shadow-[0_2px_8px_rgba(245,158,11,0.25)]",
        pad,
        className,
      )}
    >
      Pro
    </span>
  );
}
