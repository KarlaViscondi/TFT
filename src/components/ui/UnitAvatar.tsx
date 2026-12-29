"use client";

import React from "react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostFrameClass } from "@/lib/cdragon/assets";
import { ChampionTooltip } from "./ChampionTooltip";
import { ItemIconWithTooltip } from "./ItemTooltip";

interface UnitAvatarProps {
  unitId: string;
  avgTier?: number;
  isCarry?: boolean;
  items?: string[];
  tooltipItems?: string[];
  size?: "sm" | "md" | "lg";
  showName?: boolean;
}

export function UnitAvatar({
  unitId,
  avgTier = 1,
  isCarry = false,
  items = [],
  tooltipItems,
  size = "md",
  showName = true,
}: UnitAvatarProps) {
  const { data } = useCDragon();
  const champ = data?.champions[unitId];
  const cost = champ?.cost ?? 1;
  const frameClass = getCostFrameClass(cost);
  const displayName = champ?.name ?? unitId.replace(/^TFT\d+_/i, "");
  const isThreeStar = avgTier >= 2.55;
  const bestItemsForTooltip = tooltipItems ?? items;

  const boxSize =
    size === "sm"
      ? "h-10 w-10"
      : size === "lg"
      ? "h-14 w-14"
      : "h-12 w-12";

  return (
    <div className="flex flex-col items-center gap-1">
      {/* ChampionTooltip envolve apenas o avatar/moldura, sem conflitar com ItemTooltip abaixo */}
      <ChampionTooltip unitId={unitId} fallbackItems={bestItemsForTooltip}>
        <div className="relative">
          <div
            className={`${boxSize} rounded-lg ${frameClass} ${
              isCarry ? "ring-1 ring-[#A78BFA]/70" : ""
            }`}
          >
            <div className="relative z-10 h-full w-full overflow-hidden rounded-[6px] bg-[#0A0A10]">
              {champ?.icon ? (
                <img
                  src={champ.icon}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[#9CA3AF]">
                  {displayName.slice(0, 2)}
                </div>
              )}
            </div>
          </div>

          {isThreeStar && (
            <span className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 rounded bg-gradient-to-r from-amber-400 to-yellow-300 px-1 text-[10px] font-extrabold leading-tight text-slate-950 shadow">
              3★
            </span>
          )}
        </div>
      </ChampionTooltip>

      {items.length > 0 && (
        <div className="flex items-center justify-center gap-0.5">
          {items.slice(0, 3).map((itemId, idx) => (
            <ItemIconWithTooltip
              key={`${itemId}-${idx}`}
              itemId={itemId}
              size={size === "sm" ? 16 : 18}
            />
          ))}
        </div>
      )}

      {showName && (
        <span className="max-w-[64px] truncate text-center text-[11px] font-medium text-[#9CA3AF]">
          {displayName}
        </span>
      )}
    </div>
  );
}
