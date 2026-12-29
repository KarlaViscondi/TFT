"use client";

import React, { useState } from "react";
import type { AugmentTier, CDragonAugment } from "@/types/tft";

interface AugmentIconProps {
  augment: CDragonAugment;
  size?: number;
  className?: string;
}

const TIER_IMG_FILTERS: Record<AugmentTier, string> = {
  silver: "grayscale(1) brightness(1.4) contrast(1.15)",
  gold: "grayscale(1) brightness(1.15) contrast(1.1) sepia(1) saturate(4.5) hue-rotate(5deg)",
  prismatic: "grayscale(1) brightness(1.75) contrast(1.35)",
};

export function AugmentIcon({
  augment,
  size = 44,
  className = "",
}: AugmentIconProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !augment.icon) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-[#191B2B] text-[10px] font-bold text-[#9CA3AF] ${className}`}
      >
        {augment.name.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        mixBlendMode: "screen",
      }}
      className={`relative shrink-0 select-none ${className}`}
    >
      <img
        src={augment.icon}
        alt={augment.name}
        width={size}
        height={size}
        style={{ filter: TIER_IMG_FILTERS[augment.tier] }}
        onError={() => {
          console.warn("Ícone de augment quebrado:", augment.apiName, augment.icon);
          setFailed(true);
        }}
        className="h-full w-full object-contain"
      />

      {augment.tier === "prismatic" && (
        <div
          aria-hidden="true"
          style={{
            mixBlendMode: "multiply",
            background:
              "linear-gradient(135deg, #FFFFFF 0%, #67E8F9 28%, #F0ABFC 58%, #FDE68A 85%, #E0F2FE 100%)",
          }}
          className="pointer-events-none absolute inset-0"
        />
      )}
    </div>
  );
}
