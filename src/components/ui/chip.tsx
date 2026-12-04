import type { HTMLAttributes } from "react";

export type ChipProps = HTMLAttributes<HTMLSpanElement> & { tone?: "accent" | "neutral" };

export function Chip({ tone = "accent", className = "", ...props }: ChipProps) {
  return <span className={["rl-chip", tone === "neutral" && "rl-chip--neutral", className].filter(Boolean).join(" ")} {...props} />;
}
