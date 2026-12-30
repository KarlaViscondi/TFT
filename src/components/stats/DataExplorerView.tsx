"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, RotateCcw, Search, X } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  resolveItem,
} from "@/lib/cdragon/assets";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";

interface UnitFilter {
  characterId: string;
  mode: "include" | "exclude";
  minStars: 1 | 2 | 3;
  items: string[];
}

interface ItemFilter {
  itemId: string;
  mode: "include" | "exclude";
}

interface TraitFilter {
  traitId: string;
  minCount: number;
}

interface ExplorerResponse {
  summary: {
    games: number;
    avgPlacement: number;
    top4Rate: number;
    winRate: number;
    placementDistribution: number[];
  };
  topUnits: Array<{
    characterId: string;
    games: number;
    avgPlacement: number;
    delta: number;
  }>;
  topItems: Array<{
    itemId: string;
    games: number;
    avgPlacement: number;
    delta: number;
  }>;
  topTraits: Array<{
    traitId: string;
    numUnits: number;
    games: number;
    avgPlacement: number;
    delta: number;
  }>;
}

export function DataExplorerView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();

  const [unitFilters, setUnitFilters] = useState<UnitFilter[]>([]);
  const [itemFilters, setItemFilters] = useState<ItemFilter[]>([]);
  const [traitFilters, setTraitFilters] = useState<TraitFilter[]>([]);
  const [minLevel, setMinLevel] = useState<number>(0);

  const [pickerOpen, setPickerOpen] = useState<
    "unit" | "item" | "trait" | null
  >(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [suggestionSort, setSuggestionSort] = useState<"delta" | "games">(
    "delta"
  );
  const [activeTab, setActiveTab] = useState<"units" | "items" | "traits">(
    "units"
  );

  const [result, setResult] = useState<ExplorerResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const runQuery = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/stats/explorer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region: selectedPlatform,
          patch: selectedPatch,
          filters: {
            units: unitFilters,
            items: itemFilters,
            traits: traitFilters,
            minLevel,
          },
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as ExplorerResponse;
        setResult(json);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedPlatform, selectedPatch, unitFilters, itemFilters, traitFilters, minLevel]);

  useEffect(() => {
    void runQuery();
  }, [runQuery]);

  const pickerOptions = useMemo(() => {
    if (!cdragon || !pickerOpen) return [];
    const q = pickerSearch.trim().toLowerCase();

    if (pickerOpen === "unit") {
      return Object.values(cdragon.champions)
        .filter(
          (c) =>
            !unitFilters.some((u) => u.characterId === c.apiName) &&
            (!q || c.name.toLowerCase().includes(q))
        )
        .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name))
        .slice(0, 24);
    }

    if (pickerOpen === "item") {
      return Object.values(cdragon.items)
        .filter(
          (it) =>
            it.isCraftable &&
            !itemFilters.some((f) => f.itemId === it.apiName) &&
            (!q || it.name.toLowerCase().includes(q))
        )
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 24);
    }

    return Object.values(cdragon.traits)
      .filter(
        (tr) =>
          !traitFilters.some((f) => f.traitId === tr.apiName) &&
          (!q || tr.name.toLowerCase().includes(q))
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 24);
  }, [cdragon, pickerOpen, pickerSearch, unitFilters, itemFilters, traitFilters]);

  const addUnitFilter = (characterId: string) => {
    setUnitFilters((prev) => {
      if (prev.some((u) => u.characterId === characterId)) return prev;
      return [...prev, { characterId, mode: "include", minStars: 1, items: [] }];
    });
    setPickerOpen(null);
    setPickerSearch("");
  };

  const addItemFilter = (itemId: string) => {
    setItemFilters((prev) => {
      if (prev.some((it) => it.itemId === itemId)) return prev;
      return [...prev, { itemId, mode: "include" }];
    });
    setPickerOpen(null);
    setPickerSearch("");
  };

  const addTraitFilter = (traitId: string, minCount?: number) => {
    const defaultCount =
      minCount ?? cdragon?.traits[traitId]?.effects?.[0]?.minUnits ?? 2;
    setTraitFilters((prev) => {
      if (prev.some((t) => t.traitId === traitId)) return prev;
      return [...prev, { traitId, minCount: defaultCount }];
    });
    setPickerOpen(null);
    setPickerSearch("");
  };

  const clearAll = () => {
    setUnitFilters([]);
    setItemFilters([]);
    setTraitFilters([]);
    setMinLevel(0);
  };

  const sortedUnits = useMemo(() => {
    if (!result) return [];
    const copy = [...result.topUnits];
    return copy.sort((a, b) =>
      suggestionSort === "games" ? b.games - a.games : a.delta - b.delta
    );
  }, [result, suggestionSort]);

  const sortedItems = useMemo(() => {
    if (!result) return [];
    const copy = [...result.topItems];
    return copy.sort((a, b) =>
      suggestionSort === "games" ? b.games - a.games : a.delta - b.delta
    );
  }, [result, suggestionSort]);

  const sortedTraits = useMemo(() => {
    if (!result) return [];
    const copy = [...result.topTraits];
    return copy.sort((a, b) =>
      suggestionSort === "games" ? b.games - a.games : a.delta - b.delta
    );
  }, [result, suggestionSort]);

  const maxDist = Math.max(
    1,
    ...(result?.summary.placementDistribution ?? [1])
  );

  const hasFilters =
    unitFilters.length > 0 ||
    itemFilters.length > 0 ||
    traitFilters.length > 0 ||
    minLevel > 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Explorador de Dados
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Combine campeões, itens, sinergias e nível mínimo sobre partidas reais de{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>{" "}
          e veja o impacto exato no AVP.
        </p>
      </div>

      {/* Painel de Filtros */}
      <div className="relative rounded-xl border border-white/[0.08] bg-[#131420] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPickerOpen(pickerOpen === "unit" ? null : "unit");
              setPickerSearch("");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 px-3 py-1.5 text-xs font-bold text-[#C4B5FD] hover:bg-[#8B5CF6]/25 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Campeão
          </button>

          <button
            type="button"
            onClick={() => {
              setPickerOpen(pickerOpen === "item" ? null : "item");
              setPickerSearch("");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-1.5 text-xs font-bold text-[#F4F4F8] hover:border-[#8B5CF6]/45 transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-[#A78BFA]" />
            Adicionar Item
          </button>

          <button
            type="button"
            onClick={() => {
              setPickerOpen(pickerOpen === "trait" ? null : "trait");
              setPickerSearch("");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-1.5 text-xs font-bold text-[#F4F4F8] hover:border-[#8B5CF6]/45 transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-[#A78BFA]" />
            Adicionar Sinergia
          </button>

          <select
            value={minLevel}
            onChange={(e) => setMinLevel(Number(e.target.value))}
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-1.5 text-xs font-semibold text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value={0}>Nível Mínimo: Qualquer</option>
            <option value={7}>Nível 7+</option>
            <option value={8}>Nível 8+</option>
            <option value={9}>Nível 9+</option>
            <option value={10}>Nível 10</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2.5 py-1.5 text-xs font-semibold text-[#9CA3AF] hover:text-[#F4F4F8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar Filtros
            </button>
          )}
        </div>

        {/* Picker Dropdown */}
        {pickerOpen && (
          <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#0A0A10] p-3">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                autoFocus
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={`Buscar ${
                  pickerOpen === "unit"
                    ? "campeão"
                    : pickerOpen === "item"
                    ? "item"
                    : "sinergia"
                }...`}
                className="w-full rounded-lg border border-white/[0.08] bg-[#131420] py-1.5 pl-8 pr-8 text-xs text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(null)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
              {pickerOpen === "unit" &&
                (pickerOptions as Array<{ apiName: string; name: string; icon: string }>).map(
                  (c) => (
                    <button
                      key={c.apiName}
                      type="button"
                      onClick={() => addUnitFilter(c.apiName)}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#131420] px-2 py-1.5 text-left text-xs text-[#F4F4F8] hover:border-[#8B5CF6]/50 hover:bg-[#191B2B]"
                    >
                      {c.icon && (
                        <img
                          src={c.icon}
                          alt={c.name}
                          className="h-5 w-5 rounded object-cover"
                        />
                      )}
                      <span className="truncate">{c.name}</span>
                    </button>
                  )
                )}

              {pickerOpen === "item" &&
                (pickerOptions as Array<{ apiName: string; name: string; icon: string }>).map(
                  (it) => (
                    <button
                      key={it.apiName}
                      type="button"
                      onClick={() => addItemFilter(it.apiName)}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#131420] px-2 py-1.5 text-left text-xs text-[#F4F4F8] hover:border-[#8B5CF6]/50 hover:bg-[#191B2B]"
                    >
                      {it.icon && (
                        <img
                          src={it.icon}
                          alt={it.name}
                          className="h-5 w-5 rounded object-cover"
                        />
                      )}
                      <span className="truncate">{it.name}</span>
                    </button>
                  )
                )}

              {pickerOpen === "trait" &&
                (pickerOptions as Array<{ apiName: string; name: string; icon: string }>).map(
                  (tr) => (
                    <button
                      key={tr.apiName}
                      type="button"
                      onClick={() => addTraitFilter(tr.apiName)}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#131420] px-2 py-1.5 text-left text-xs text-[#F4F4F8] hover:border-[#8B5CF6]/50 hover:bg-[#191B2B]"
                    >
                      {tr.icon && (
                        <img
                          src={tr.icon}
                          alt={tr.name}
                          className="h-4 w-4 object-contain"
                        />
                      )}
                      <span className="truncate">{tr.name}</span>
                    </button>
                  )
                )}
            </div>
          </div>
        )}

        {/* Chips de Filtros Ativos */}
        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
            {unitFilters.map((uf) => {
              const champ = cdragon?.champions[uf.characterId];
              return (
                <div
                  key={uf.characterId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 px-2 py-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setUnitFilters((prev) =>
                        prev.map((x) =>
                          x.characterId === uf.characterId
                            ? {
                                ...x,
                                mode:
                                  x.mode === "include" ? "exclude" : "include",
                              }
                            : x
                        )
                      )
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                      uf.mode === "include"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {uf.mode === "include" ? "COM" : "SEM"}
                  </button>
                  {champ?.icon && (
                    <img
                      src={champ.icon}
                      alt={champ.name}
                      className="h-5 w-5 rounded object-cover"
                    />
                  )}
                  <span className="font-semibold text-[#F4F4F8]">
                    {champ?.name ?? uf.characterId}
                  </span>

                  {uf.mode === "include" && (
                    <select
                      value={uf.minStars}
                      onChange={(e) =>
                        setUnitFilters((prev) =>
                          prev.map((x) =>
                            x.characterId === uf.characterId
                              ? {
                                  ...x,
                                  minStars: Number(e.target.value) as 1 | 2 | 3,
                                }
                              : x
                          )
                        )
                      }
                      className="rounded bg-[#0A0A10] px-1 py-0.5 text-[10px] font-bold text-amber-300 focus:outline-none"
                    >
                      <option value={1}>1★+</option>
                      <option value={2}>2★+</option>
                      <option value={3}>3★</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setUnitFilters((prev) =>
                        prev.filter((x) => x.characterId !== uf.characterId)
                      )
                    }
                    className="text-[#9CA3AF] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}

            {itemFilters.map((itf) => {
              const info = resolveItem(itf.itemId, cdragon?.items);
              return (
                <div
                  key={itf.itemId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0A0A10] px-2 py-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setItemFilters((prev) =>
                        prev.map((x) =>
                          x.itemId === itf.itemId
                            ? {
                                ...x,
                                mode:
                                  x.mode === "include" ? "exclude" : "include",
                              }
                            : x
                        )
                      )
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                      itf.mode === "include"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {itf.mode === "include" ? "COM" : "SEM"}
                  </button>
                  {info?.icon && (
                    <img
                      src={info.icon}
                      alt={info.name}
                      className="h-5 w-5 rounded object-cover"
                    />
                  )}
                  <span className="font-semibold text-[#F4F4F8]">
                    {info?.name ?? itf.itemId}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setItemFilters((prev) =>
                        prev.filter((x) => x.itemId !== itf.itemId)
                      )
                    }
                    className="text-[#9CA3AF] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}

            {traitFilters.map((tf) => {
              const tr = cdragon?.traits[tf.traitId];
              return (
                <div
                  key={tf.traitId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0A0A10] px-2 py-1 text-xs"
                >
                  {tr?.icon && (
                    <img
                      src={tr.icon}
                      alt={tr.name}
                      className="h-4 w-4 object-contain"
                    />
                  )}
                  <span className="font-semibold text-[#F4F4F8]">
                    {tr?.name ?? tf.traitId}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={tf.minCount}
                    onChange={(e) =>
                      setTraitFilters((prev) =>
                        prev.map((x) =>
                          x.traitId === tf.traitId
                            ? { ...x, minCount: Math.max(1, Number(e.target.value)) }
                            : x
                        )
                      )
                    }
                    className="w-10 rounded bg-[#131420] px-1 py-0.5 text-center text-[11px] font-bold text-[#C4B5FD]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTraitFilters((prev) =>
                        prev.filter((x) => x.traitId !== tf.traitId)
                      )
                    }
                    className="text-[#9CA3AF] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bloco de Resultado: Loading Skeleton ou KPIs + Distribuição 1º ao 8º */}
      {loading ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#8B5CF6]/35 bg-[#131420] px-4 py-3 text-xs font-semibold text-[#C4B5FD]">
            <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
            <span>Buscando partidas e calculando estatísticas...</span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-6">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-white/[0.08] bg-[#1A1B2E]"
                />
              ))}
            </div>
            <div className="h-24 animate-pulse rounded-xl border border-white/[0.08] bg-[#1A1B2E] lg:col-span-6" />
          </div>

          <div className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#1A1B2E]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-6">
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <p className="text-[11px] font-semibold uppercase text-[#9CA3AF]">
                  Jogos
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#F4F4F8]">
                  {result?.summary.games ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <p className="text-[11px] font-semibold uppercase text-[#9CA3AF]">
                  AVP
                </p>
                <p
                  className={`mt-1 text-2xl font-extrabold ${
                    result && result.summary.games > 0
                      ? getAvpTextClass(result.summary.avgPlacement)
                      : "text-[#F4F4F8]"
                  }`}
                >
                  {result?.summary.games
                    ? result.summary.avgPlacement.toFixed(2)
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <p className="text-[11px] font-semibold uppercase text-[#9CA3AF]">
                  Top 4%
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#F4F4F8]">
                  {result?.summary.games
                    ? `${result.summary.top4Rate.toFixed(1)}%`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <p className="text-[11px] font-semibold uppercase text-[#9CA3AF]">
                  Win%
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#C4B5FD]">
                  {result?.summary.games
                    ? `${result.summary.winRate.toFixed(1)}%`
                    : "—"}
                </p>
              </div>
            </div>

            {/* Gráfico de Distribuição 1º ao 8º */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:col-span-6">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                Distribuição de Colocações (1º ao 8º)
              </p>
              <div className="flex h-24 items-end gap-2">
                {(result?.summary.placementDistribution ?? Array(8).fill(0)).map(
                  (count, idx) => {
                    const pct = Math.round((count / maxDist) * 100);
                    const isTop4 = idx < 4;
                    return (
                      <div
                        key={idx}
                        className="flex flex-1 flex-col items-center gap-1"
                      >
                        <span className="text-[10px] font-semibold text-[#9CA3AF]">
                          {count}
                        </span>
                        <div className="flex h-14 w-full items-end rounded bg-[#0A0A10] p-0.5">
                          <div
                            style={{ height: `${Math.max(4, pct)}%` }}
                            className={`w-full rounded-sm transition-all ${
                              idx === 0
                                ? "bg-gradient-to-t from-[#8B5CF6] to-emerald-400"
                                : isTop4
                                ? "bg-gradient-to-t from-[#7C3AED] to-[#A78BFA]"
                                : "bg-slate-600/70"
                            }`}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-[#9CA3AF]">
                          {idx + 1}º
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          </div>

      {/* Tabelas Interativas de Sugestões (clique adiciona filtro na hora) */}
      <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "units", label: "Melhores Campeões" },
                { id: "items", label: "Melhores Itens" },
                { id: "traits", label: "Melhores Sinergias" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeTab === tab.id
                    ? "bg-[#8B5CF6] text-white"
                    : "bg-[#0A0A10] text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#9CA3AF]">
              Clique em qualquer linha para filtrar • Ordenar:
            </span>
            <select
              value={suggestionSort}
              onChange={(e) =>
                setSuggestionSort(e.target.value as "delta" | "games")
              }
              className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2.5 py-1 text-xs font-semibold text-[#F4F4F8]"
            >
              <option value="delta">Melhor Delta AVP</option>
              <option value="games">Mais Jogos</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] text-xs uppercase text-[#9CA3AF]">
              <tr>
                <th className="px-3 py-2.5">
                  {activeTab === "units"
                    ? "Campeão"
                    : activeTab === "items"
                    ? "Item"
                    : "Sinergia"}
                </th>
                <th className="px-3 py-2.5">Jogos</th>
                <th className="px-3 py-2.5">AVP</th>
                <th className="px-3 py-2.5">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {activeTab === "units" &&
                sortedUnits.map((u) => {
                  const champ = cdragon?.champions[u.characterId];
                  const cost = champ?.cost ?? 1;
                  return (
                    <tr
                      key={u.characterId}
                      onClick={() => addUnitFilter(u.characterId)}
                      className="cursor-pointer hover:bg-[#191B2B] transition-colors"
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ChampionTooltip unitId={u.characterId}>
                            <div
                              className={`h-8 w-8 rounded-md ${getCostFrameClass(
                                cost
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#0A0A10]">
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
                            {champ?.name ?? u.characterId}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#9CA3AF]">{u.games}</td>
                      <td
                        className={`px-3 py-2.5 font-bold ${getAvpTextClass(
                          u.avgPlacement
                        )}`}
                      >
                        {u.avgPlacement.toFixed(2)}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-extrabold ${
                          u.delta <= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {u.delta > 0 ? `+${u.delta.toFixed(2)}` : u.delta.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}

              {activeTab === "items" &&
                sortedItems.map((it) => {
                  const info = resolveItem(it.itemId, cdragon?.items);
                  return (
                    <tr
                      key={it.itemId}
                      onClick={() => addItemFilter(it.itemId)}
                      className="cursor-pointer hover:bg-[#191B2B] transition-colors"
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ItemIconWithTooltip itemId={it.itemId} size={28} />
                          <span className="font-semibold text-[#F4F4F8]">
                            {info?.name ?? it.itemId}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#9CA3AF]">{it.games}</td>
                      <td
                        className={`px-3 py-2.5 font-bold ${getAvpTextClass(
                          it.avgPlacement
                        )}`}
                      >
                        {it.avgPlacement.toFixed(2)}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-extrabold ${
                          it.delta <= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {it.delta > 0 ? `+${it.delta.toFixed(2)}` : it.delta.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}

              {activeTab === "traits" &&
                sortedTraits.map((tr) => {
                  const info = cdragon?.traits[tr.traitId];
                  return (
                    <tr
                      key={`${tr.traitId}-${tr.numUnits}`}
                      onClick={() => addTraitFilter(tr.traitId, tr.numUnits)}
                      className="cursor-pointer hover:bg-[#191B2B] transition-colors"
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          {info?.icon && (
                            <img
                              src={info.icon}
                              alt={info.name}
                              className="h-5 w-5 object-contain"
                            />
                          )}
                          <span className="font-semibold text-[#F4F4F8]">
                            {tr.numUnits} {info?.name ?? tr.traitId}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#9CA3AF]">{tr.games}</td>
                      <td
                        className={`px-3 py-2.5 font-bold ${getAvpTextClass(
                          tr.avgPlacement
                        )}`}
                      >
                        {tr.avgPlacement.toFixed(2)}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-extrabold ${
                          tr.delta <= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {tr.delta > 0 ? `+${tr.delta.toFixed(2)}` : tr.delta.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
