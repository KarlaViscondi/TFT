"use client";

import React, { useState } from "react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { resolveItem } from "@/lib/cdragon/assets";
import { ItemImage } from "./ItemImage";

interface ItemIconWithTooltipProps {
  itemId: string;
  size?: number;
  className?: string;
}

export function ItemIconWithTooltip({
  itemId,
  size = 24,
  className = "",
}: ItemIconWithTooltipProps) {
  const { data } = useCDragon();
  const [open, setOpen] = useState(false);

  const item = resolveItem(itemId, data?.items);
  if (!item) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center rounded border border-white/[0.08] bg-[#131420] text-[9px] text-[#9CA3AF] ${className}`}
        title={itemId}
      >
        ?
      </span>
    );
  }

  const recipeItems = item.composition
    .map((compId) => resolveItem(compId, data?.items))
    .filter(Boolean);

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <ItemImage
        itemId={itemId}
        src={item.icon}
        alt={item.name}
        size={size}
        className={`transition-transform hover:scale-110 hover:border-[#8B5CF6]/70 ${className}`}
      />

      {open && (
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-72 -translate-x-1/2 rounded-xl border border-[#8B5CF6]/35 bg-[#131420]/95 p-3 text-left shadow-2xl shadow-black/80 backdrop-blur-md"
        >
          <div className="flex items-center gap-2.5">
            <ItemImage
              itemId={item.apiName}
              src={item.icon}
              alt={item.name}
              size={36}
              className="rounded-md border-white/[0.12]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#F4F4F8]">
                {item.name}
              </p>
              {recipeItems.length === 2 && (
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#C4B5FD]">
                  <ItemImage
                    itemId={recipeItems[0]!.apiName}
                    src={recipeItems[0]!.icon}
                    alt={recipeItems[0]!.name}
                    size={16}
                  />
                  <span>+</span>
                  <ItemImage
                    itemId={recipeItems[1]!.apiName}
                    src={recipeItems[1]!.icon}
                    alt={recipeItems[1]!.name}
                    size={16}
                  />
                  <span className="truncate text-[#9CA3AF]">
                    ({recipeItems[0]!.name} + {recipeItems[1]!.name})
                  </span>
                </div>
              )}
            </div>
          </div>

          {item.desc && (
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#D1D5DB]">
              {item.desc}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
