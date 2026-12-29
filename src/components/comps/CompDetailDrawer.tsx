"use client";

import React, { useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import type { CompStatsRow } from "@/types/tft";
import { TierBadge } from "@/components/ui/TierBadge";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";
import { UnitAvatar } from "@/components/ui/UnitAvatar";
import { HexBoard } from "./HexBoard";

interface CompDetailDrawerProps {
  comp: CompStatsRow | null;
  onClose: () => void;
}

export function CompDetailDrawer({ comp, onClose }: CompDetailDrawerProps) {
  const { data } = useCDragon();
  const [copied, setCopied] = useState(false);

  if (!comp) return null;

  const handleCopySummary = async () => {
    const unitList = comp.core_units
      .map((u) => {
        const name = data?.champions[u.unit_id]?.name ?? u.unit_id;
        const items = u.best_items
          .map((id) => data?.items[id]?.name ?? id)
          .join(", ");
        return items ? `${name} (${items})` : name;
      })
      .join(" | ");

    const summary = `[Tier ${comp.tier}] ${comp.name} — AVP: ${Number(
      comp.avg_placement
    ).toFixed(2)} | Top4: ${Number(comp.top4_rate).toFixed(
      1
    )}% | Win: ${Number(comp.win_rate).toFixed(1)}%\nPeças: ${unitList}`;

    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const carries = comp.core_units.filter(
    (u) => u.is_carry || u.best_items.length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-3xl overflow-y-auto border-l border-slate-800 bg-[#0D1018] p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <TierBadge tier={comp.tier} size="lg" />
            <div>
              <h2 className="text-xl font-bold text-slate-50">{comp.name}</h2>
              <p className="text-xs text-slate-400">
                Servidor: <span className="uppercase">{comp.platform}</span> •{" "}
                {comp.games_played} jogos analisados
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar Resumo
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Métricas */}
        <div className="mt-4 grid grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#111520] p-3 text-center">
            <p className="text-[11px] uppercase text-slate-400">AVP</p>
            <p className="mt-0.5 text-lg font-bold text-emerald-400">
              {Number(comp.avg_placement).toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111520] p-3 text-center">
            <p className="text-[11px] uppercase text-slate-400">Top 4%</p>
            <p className="mt-0.5 text-lg font-bold text-slate-100">
              {Number(comp.top4_rate).toFixed(1)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111520] p-3 text-center">
            <p className="text-[11px] uppercase text-slate-400">Win%</p>
            <p className="mt-0.5 text-lg font-bold text-amber-300">
              {Number(comp.win_rate).toFixed(1)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111520] p-3 text-center">
            <p className="text-[11px] uppercase text-slate-400">Jogos</p>
            <p className="mt-0.5 text-lg font-bold text-slate-200">
              {comp.games_played}
            </p>
          </div>
        </div>

        {/* Tabuleiro Hexagonal 4x7 Interativo */}
        <div className="mt-5">
          <HexBoard units={comp.core_units} />
        </div>

        {/* Itens Principais (BiS) e Itens Substitutos */}
        <div className="mt-5 rounded-xl border border-slate-800 bg-[#111520] p-4">
          <h4 className="mb-3 text-sm font-bold text-slate-100">
            Prioridade de Itens (BiS) & Substitutos
          </h4>

          <div className="space-y-3">
            {carries.map((u) => {
              const champ = data?.champions[u.unit_id];
              return (
                <div
                  key={u.unit_id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-800/80 bg-[#0B0E16] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <UnitAvatar
                      unitId={u.unit_id}
                      avgTier={u.avg_tier}
                      isCarry={u.is_carry}
                      size="sm"
                      showName={false}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-100">
                        {champ?.name ?? u.unit_id}
                        {u.is_carry && (
                          <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            CARRY
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">
                        Presente em {Number(u.frequency).toFixed(0)}% dos jogos •{" "}
                        {Number(u.avg_tier).toFixed(1)}★ média
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="block text-[10px] uppercase text-slate-400 mb-1">
                        BiS (Top 3)
                      </span>
                      <div className="flex items-center gap-1.5">
                        {u.best_items.map((itemId, idx) => (
                          <ItemIconWithTooltip
                            key={`${itemId}-${idx}`}
                            itemId={itemId}
                            size={28}
                          />
                        ))}
                      </div>
                    </div>

                    {u.alt_items && u.alt_items.length > 0 && (
                      <div>
                        <span className="block text-[10px] uppercase text-slate-400 mb-1">
                          Substitutos
                        </span>
                        <div className="flex items-center gap-1.5">
                          {u.alt_items.map((itemId, idx) => (
                            <ItemIconWithTooltip
                              key={`${itemId}-alt-${idx}`}
                              itemId={itemId}
                              size={26}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
