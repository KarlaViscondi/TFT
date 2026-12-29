"use client";

import React, { useState } from "react";
import { useCDragon } from "@/components/providers/CDragonProvider";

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

  const item = data?.items[itemId];
  if (!item) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center rounded bg-slate-800 border border-slate-700 text-[9px] text-slate-400 ${className}`}
        title={itemId}
      >
        ?
      </span>
    );
  }

  const recipeItems = item.composition
    .map((compId) => data?.items[compId])
    .filter(Boolean);

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <img
        src={item.icon}
        alt={item.name}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded border border-slate-700/90 bg-slate-900 object-cover transition-transform hover:scale-110 ${className}`}
      />

      {open && (
        <div className="pointer-events-none fixed z-50 hidden" aria-hidden />
      )}

      {open && (
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-72 -translate-x-1/2 rounded-xl border border-slate-700 bg-[#111520] p-3 text-left shadow-2xl shadow-black/80"
        >
          <div className="flex items-center gap-2.5">
            <img
              src={item.icon}
              alt={item.name}
              className="h-9 w-9 rounded-md border border-slate-600 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-50">
                {item.name}
              </p>
              {recipeItems.length === 2 && (
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300">
                  <img
                    src={recipeItems[0]!.icon}
                    alt={recipeItems[0]!.name}
                    className="h-4 w-4 rounded border border-slate-600"
                  />
                  <span>+</span>
                  <img
                    src={recipeItems[1]!.icon}
                    alt={recipeItems[1]!.name}
                    className="h-4 w-4 rounded border border-slate-600"
                  />
                  <span className="truncate text-slate-400">
                    ({recipeItems[0]!.name} + {recipeItems[1]!.name})
                  </span>
                </div>
              )}
            </div>
          </div>

          {item.desc && (
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">
              {item.desc}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
