"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, Plus, Search, Sparkles, X } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostFrameClass, normalizeText } from "@/lib/cdragon/assets";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";

interface HandBuilderBarProps {
  selectedComponents: Record<string, number>;
  selectedEarlyUnits: string[];
  sortByMatch: boolean;
  onToggleComponent: (apiName: string) => void;
  onToggleEarlyUnit: (apiName: string) => void;
  onToggleSortByMatch: (val: boolean) => void;
  onClearAll: () => void;
}

export function HandBuilderBar({
  selectedComponents,
  selectedEarlyUnits,
  sortByMatch,
  onToggleComponent,
  onToggleEarlyUnit,
  onToggleSortByMatch,
  onClearAll,
}: HandBuilderBarProps) {
  const { data } = useCDragon();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [costTab, setCostTab] = useState<1 | 2 | 3>(1);
  const [unitSearch, setUnitSearch] = useState("");

  const components = data?.components ?? [];

  const totalComponentsCount = Object.values(selectedComponents).reduce(
    (s, n) => s + n,
    0
  );
  const hasAnySelection =
    totalComponentsCount > 0 || selectedEarlyUnits.length > 0;

  const pickerChampions = useMemo(() => {
    if (!data || !pickerOpen) return [];
    const q = normalizeText(unitSearch.trim());
    return Object.values(data.champions)
      .filter((c) => {
        if (q) {
          return c.cost <= 3 && normalizeText(c.name).includes(q);
        }
        return c.cost === costTab;
      })
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  }, [data, pickerOpen, costTab, unitSearch]);

  if (components.length === 0) return null;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-3.5 space-y-3">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#A78BFA]">
            Assistente de Abertura / Pivot
          </span>
          <span className="hidden md:inline text-xs text-[#9CA3AF]">
            • Clique nos componentes (até 2x) e nos campeões iniciais para achar o melhor caminho
          </span>
        </div>

        <div className="flex items-center gap-2">
          {hasAnySelection && (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-2.5 py-1 text-xs font-semibold text-[#C4B5FD]">
                <input
                  type="checkbox"
                  checked={sortByMatch}
                  onChange={(e) => onToggleSortByMatch(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
                Ordenar por Melhor Match
              </label>

              <button
                type="button"
                aria-label="Limpar todos os filtros da mão"
                onClick={() => {
                  setUnitSearch("");
                  onClearAll();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2.5 py-1 text-xs font-medium text-[#9CA3AF] hover:border-[#8B5CF6]/45 hover:text-[#F4F4F8] transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Limpar tudo
              </button>
            </>
          )}
        </div>
      </div>

      {/* Linha 1: Componentes na Mão (com suporte a x2) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full sm:w-auto text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
          Componentes:
        </span>
        {components.map((comp) => {
          const count = selectedComponents[comp.apiName] ?? 0;
          const active = count > 0;
          return (
            <button
              key={comp.apiName}
              type="button"
              onClick={() => onToggleComponent(comp.apiName)}
              title={`${comp.name} (clique para alternar 1x / 2x)`}
              className={`relative flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-all ${
                active
                  ? "border-[#8B5CF6]/70 bg-[#8B5CF6]/20 text-[#C4B5FD] shadow-sm shadow-[#8B5CF6]/25"
                  : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-[#8B5CF6]/35 hover:bg-[#191B2B] hover:text-[#F4F4F8]"
              }`}
            >
              <img
                src={comp.icon}
                alt={comp.name}
                className="h-5 w-5 rounded border border-white/[0.1] object-cover"
              />
              <span className="hidden lg:inline">{comp.name}</span>
              {count >= 2 && (
                <span className="rounded bg-[#8B5CF6] px-1 text-[10px] font-extrabold text-white">
                  x{count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Linha 2: Campeões Iniciais (Custo 1-3) */}
      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
          Na mão (Custo 1–3):
        </span>

        {selectedEarlyUnits.map((uid) => {
          const champ = data?.champions[uid];
          const cost = champ?.cost ?? 1;
          return (
            <div
              key={uid}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 px-2 py-1 text-xs"
            >
              <ChampionTooltip unitId={uid}>
                <div className={`h-5 w-5 rounded ${getCostFrameClass(cost)}`}>
                  <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                    {champ?.icon && (
                      <img
                        src={champ.icon}
                        alt={champ.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                </div>
              </ChampionTooltip>
              <span className="font-semibold text-[#F4F4F8]">
                {champ?.name ?? uid}
              </span>
              <button
                type="button"
                aria-label={`Remover ${champ?.name ?? uid}`}
                onClick={() => onToggleEarlyUnit(uid)}
                className="text-[#9CA3AF] hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2.5 py-1 text-xs font-semibold text-[#C4B5FD] hover:border-[#8B5CF6]/45 hover:bg-[#191B2B] transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar Campeões (Custo 1–3)</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${
              pickerOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {selectedEarlyUnits.length >= 5 && (
          <span className="text-[11px] text-[#9CA3AF]">(máx. 5)</span>
        )}
      </div>

      {/* Seletor Retrátil de Campeões Custo 1 | 2 | 3 */}
      {pickerOpen && (
        <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#0A0A10] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#131420] p-0.5">
              {([1, 2, 3] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCostTab(c);
                    setUnitSearch("");
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                    costTab === c && !unitSearch
                      ? "bg-[#8B5CF6] text-white"
                      : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                  }`}
                >
                  Custo {c}
                </button>
              ))}
            </div>

            <div className="relative flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
                placeholder="Buscar campeão custo 1–3..."
                className="w-full rounded-lg border border-white/[0.08] bg-[#131420] py-1 pl-8 pr-3 text-xs text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pt-1">
            {pickerChampions.map((champ) => {
              const selected = selectedEarlyUnits.includes(champ.apiName);
              const disabled = !selected && selectedEarlyUnits.length >= 5;
              return (
                <ChampionTooltip key={champ.apiName} unitId={champ.apiName}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleEarlyUnit(champ.apiName)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-all ${
                      selected
                        ? "border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#C4B5FD]"
                        : disabled
                        ? "opacity-40 cursor-not-allowed border-white/[0.06] bg-[#131420] text-[#6B7280]"
                        : "border-white/[0.08] bg-[#131420] text-[#D1D5DB] hover:border-[#8B5CF6]/45 hover:bg-[#191B2B]"
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded ${getCostFrameClass(
                        champ.cost
                      )}`}
                    >
                      <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#0A0A10]">
                        {champ.icon && (
                          <img
                            src={champ.icon}
                            alt={champ.name}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    </div>
                    <span>{champ.name}</span>
                  </button>
                </ChampionTooltip>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
