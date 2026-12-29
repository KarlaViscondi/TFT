import React from "react";
import type { TierRank } from "@/types/tft";

const TIER_STYLES: Record<TierRank, string> = {
  S: "bg-gradient-to-br from-[#8B5CF6] via-[#A855F7] to-[#F59E0B] text-white shadow-md shadow-[#8B5CF6]/30 border-[#C4B5FD]/60",
  A: "bg-gradient-to-br from-[#7C3AED] to-[#6366F1] text-white shadow-md shadow-[#7C3AED]/20 border-[#A78BFA]/45",
  B: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20 border-sky-400/50",
  C: "bg-[#1F2235] text-[#9CA3AF] border-white/[0.12]",
};

export function TierBadge({
  tier,
  size = "md",
}: {
  tier: TierRank;
  size?: "sm" | "md" | "lg";
}) {
  const sizeClass =
    size === "sm"
      ? "h-6 w-6 text-xs"
      : size === "lg"
      ? "h-10 w-10 text-lg"
      : "h-8 w-8 text-sm";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border font-extrabold tracking-tight ${sizeClass} ${TIER_STYLES[tier]}`}
    >
      {tier}
    </span>
  );
}
