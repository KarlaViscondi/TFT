import React from "react";
import type { TierRank } from "@/types/tft";

const TIER_STYLES: Record<TierRank, string> = {
  S: "bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/25 border-amber-300",
  A: "bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-md shadow-purple-500/20 border-purple-400",
  B: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20 border-sky-400",
  C: "bg-slate-700 text-slate-200 border-slate-500",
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
      className={`inline-flex items-center justify-center rounded-lg border font-extrabold tracking-tight ${sizeClass} ${TIER_STYLES[tier]}`}
    >
      {tier}
    </span>
  );
}
