"use client";

import React from "react";
import { ChevronRight } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import type { CompStatsRow } from "@/types/tft";
import { TierBadge } from "@/components/ui/TierBadge";
import { UnitAvatar } from "@/components/ui/UnitAvatar";

interface CompCardProps {
  comp: CompStatsRow;
  matchedComponentsCount?: number;
  onSelect: (comp: CompStatsRow) => void;
}

export function CompCard({
  comp,
  matchedComponentsCount = 0,
  onSelect,
}: CompCardProps) {
  const { data } = useCDragon();

  return (
    <div
      onClick={() => onSelect(comp)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(comp);
        }
      }}
      className={`group cursor-pointer rounded-xl border bg-[#111520] p-4 transition-all hover:border-amber-500/50 hover:bg-[#151A28] ${
        matchedComponentsCount > 0
          ? "border-amber-500/40 ring-1 ring-amber-500/20"
          : "border-slate-800"
      }`}
    >
      {/* Header do Card: Tier + Nome + Traits + Métricas */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <TierBadge tier={comp.tier} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-50 group-hover:text-amber-300 transition-colors">
                {comp.name}
              </h3>
              {matchedComponentsCount > 0 && (
                <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {matchedComponentsCount} componente{matchedComponentsCount > 1 ? "s" : ""} compatível
                </span>
              )}
            </div>

            {/* Traits ativas */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {comp.core_traits.slice(0, 5).map((tr) => {
                const traitInfo = data?.traits[tr.trait_id];
                return (
                  <span
                    key={tr.trait_id}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] font-medium text-slate-300"
                  >
                    {traitInfo?.icon && (
                      <img
                        src={traitInfo.icon}
                        alt={traitInfo.name}
                        className="h-3.5 w-3.5 object-contain"
                      />
                    )}
                    <span>
                      {tr.num_units} {traitInfo?.name ?? tr.trait_id}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Métricas */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-3 lg:border-t-0 lg:pt-0">
          <div className="grid grid-cols-4 gap-4 text-center sm:gap-6">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                AVP
              </p>
              <p
                className={`text-sm font-bold ${
                  comp.avg_placement <= 4.1
                    ? "text-emerald-400"
                    : comp.avg_placement <= 4.5
                    ? "text-sky-400"
                    : "text-slate-200"
                }`}
              >
                {Number(comp.avg_placement).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Top 4%
              </p>
              <p className="text-sm font-bold text-slate-100">
                {Number(comp.top4_rate).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Win%
              </p>
              <p className="text-sm font-bold text-amber-300">
                {Number(comp.win_rate).toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Jogos
              </p>
              <p className="text-sm font-semibold text-slate-300">
                {comp.games_played}
              </p>
            </div>
          </div>

          <ChevronRight className="hidden h-5 w-5 text-slate-500 group-hover:text-amber-400 sm:block" />
        </div>
      </div>

      {/* Fileira de Campeões com borda por custo e BiS */}
      <div className="mt-4 flex flex-wrap items-start gap-3 border-t border-slate-800/70 pt-3.5">
        {comp.core_units.map((u) => (
          <UnitAvatar
            key={u.unit_id}
            unitId={u.unit_id}
            avgTier={u.avg_tier}
            isCarry={u.is_carry}
            items={u.is_carry ? u.best_items : u.best_items.slice(0, 2)}
            size="md"
          />
        ))}
      </div>
    </div>
  );
}
