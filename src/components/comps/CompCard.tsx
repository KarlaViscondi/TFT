"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  Copy,
  Hammer,
  Link2,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  getCostGlowClass,
  getCostSpinClass,
  resolveItem,
} from "@/lib/cdragon/assets";
import { recommendAugmentsForComp } from "@/lib/tft/augmentRecommender";
import {
  findBestItemHolderForComp,
  type PivotMatchResult,
} from "@/lib/tft/pivotMatcher";
import { buildCompGameplan } from "@/lib/tft/gameplanBuilder";
import type { CompCoreUnit, CompStatsRow } from "@/types/tft";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";
import { TierBadge } from "@/components/ui/TierBadge";
import { UnitAvatar } from "@/components/ui/UnitAvatar";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";
import { AugmentsCard } from "./AugmentsCard";
import { HexBoard } from "./HexBoard";

interface CompCardProps {
  comp: CompStatsRow;
  expanded: boolean;
  hasHandFilters?: boolean;
  pivot?: PivotMatchResult | null;
  dimmed?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onToggleExpand: () => void;
  initialBoardParam?: string | null;
  onBoardChange?: (serialized: string | null) => void;
  cardRef?: (el: HTMLDivElement | null) => void;
}

function MiniHexUnit({ unit }: { unit: CompCoreUnit }) {
  const { data } = useCDragon();
  const champ = data?.champions[unit.unit_id];
  const cost = champ?.cost ?? 1;
  const frameClass = getCostFrameClass(cost);
  const name = champ?.name ?? unit.unit_id.replace(/^DA_|^TFT\d+_/gi, "");

  return (
    <div className="flex flex-col items-center gap-1">
      <ChampionTooltip unitId={unit.unit_id} fallbackItems={unit.best_items}>
        <div className={`tft-hex h-10 w-10 ${frameClass}`}>
          <div className="tft-hex relative z-10 h-full w-full overflow-hidden bg-[#0A0A10]">
            {champ?.icon ? (
              <img
                src={champ.icon}
                alt={name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#9CA3AF]">
                {name.slice(0, 2)}
              </span>
            )}
          </div>
        </div>
      </ChampionTooltip>
      <span className="max-w-[56px] truncate text-[10px] text-[#9CA3AF]">
        {name}
      </span>
    </div>
  );
}

export function CompCard({
  comp,
  expanded,
  hasHandFilters = false,
  pivot = null,
  dimmed = false,
  isFavorite = false,
  onToggleFavorite,
  onToggleExpand,
  initialBoardParam = null,
  onBoardChange,
  cardRef,
}: CompCardProps) {
  const { data, unitBestItems } = useCDragon();
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [boardResetSignal, setBoardResetSignal] = useState(0);

  // Roster principal (excluindo unidades flex secundárias)
  const rosterUnits = useMemo(
    () => (comp.core_units ?? []).filter((u) => !u.is_flex),
    [comp.core_units]
  );

  // Unidades flex (10%-45% presença secundária) + Fallback para campeões >= 4 de custo que compartilham traits
  const flexUnits = useMemo(() => {
    const fromCluster = (comp.core_units ?? [])
      .filter((u) => u.is_flex)
      .slice(0, 3);
    if (!expanded || !data || fromCluster.length >= 2) return fromCluster;

    const existingIds = new Set([
      ...rosterUnits.map((u) => u.unit_id),
      ...fromCluster.map((u) => u.unit_id),
    ]);

    const compTraitNames = new Set(
      comp.core_traits
        .slice(0, 3)
        .map((t) => (data.traits[t.trait_id]?.name ?? t.trait_id).toLowerCase())
    );

    const fallbackFlex: CompCoreUnit[] = Object.values(data.champions)
      .filter(
        (c) =>
          c.cost >= 4 &&
          !existingIds.has(c.apiName) &&
          c.traits.some((tr) => compTraitNames.has(tr.toLowerCase()))
      )
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 3 - fromCluster.length)
      .map((c) => ({
        unit_id: c.apiName,
        frequency: 0,
        avg_tier: 1,
        is_carry: false,
        is_flex: true,
        best_items: [],
        alt_items: [],
      }));

    return [...fromCluster, ...fallbackFlex].slice(0, 3);
  }, [comp.core_units, comp.core_traits, expanded, data, rosterUnits]);

  const itemHolders = useMemo(
    () =>
      rosterUnits
        .filter((u) => u.is_item_holder || u.best_items.length > 0)
        .slice(0, 3),
    [rosterUnits]
  );

  const mainCarry = useMemo(
    () =>
      rosterUnits.find((u) => u.is_carry) ?? itemHolders[0] ?? rosterUnits[0],
    [rosterUnits, itemHolders]
  );

  const augmentRec = useMemo(() => {
    if (!expanded || !data) return null;
    return recommendAugmentsForComp(comp, data);
  }, [expanded, comp, data]);

  const bestHolder = useMemo(() => {
    if (pivot?.bestItemHolder) return pivot.bestItemHolder;
    if (!expanded || !data) return null;
    return findBestItemHolderForComp(comp, unitBestItems, data);
  }, [pivot, expanded, data, comp, unitBestItems]);

  // Early Units: 3-4 campeões custo 1-2 da comp ou que compartilham as traits principais (1-2 tanks + 1-2 carries)
  const earlyUnits = useMemo(() => {
    if (!expanded || !data) return [];
    const fromRoster = rosterUnits
      .filter((u) => (data.champions[u.unit_id]?.cost ?? 1) <= 2)
      .sort((a, b) => b.frequency - a.frequency);
    if (fromRoster.length >= 3) return fromRoster.slice(0, 4);

    const compTraitNames = new Set(
      comp.core_traits
        .slice(0, 3)
        .map((t) => (data.traits[t.trait_id]?.name ?? t.trait_id).toLowerCase())
    );
    const existingIds = new Set(fromRoster.map((u) => u.unit_id));

    const candidates = Object.values(data.champions).filter(
      (c) =>
        c.cost <= 2 &&
        !existingIds.has(c.apiName) &&
        c.traits.some((tr) => compTraitNames.has(tr.toLowerCase()))
    );

    const melee = candidates.filter((c) => (c.stats?.range ?? 1) <= 2).slice(0, 2);
    const ranged = candidates.filter((c) => (c.stats?.range ?? 1) >= 3).slice(0, 2);
    const picked = [...melee, ...ranged];
    for (const c of candidates) {
      if (picked.length >= 4) break;
      if (!picked.some((p) => p.apiName === c.apiName)) picked.push(c);
    }

    const fallbackUnits: CompCoreUnit[] = picked
      .slice(0, 4 - fromRoster.length)
      .map((c) => ({
        unit_id: c.apiName,
        frequency: 0,
        avg_tier: 1,
        is_carry: false,
        best_items: [],
        alt_items: [],
      }));

    return [...fromRoster, ...fallbackUnits].slice(0, 4);
  }, [expanded, data, rosterUnits, comp.core_traits]);

  // Item Priority: 4-5 componentes básicos mais exigidos pelos itens BiS (peso 1.5x pro carry, fallback alt_items)
  const componentPriority = useMemo(() => {
    if (!expanded || !data) return [];
    const counts = new Map<string, number>();

    const addFromItems = (items: string[], weight: number) => {
      for (const itemId of items) {
        const info = resolveItem(itemId, data.items);
        for (const compId of info?.composition ?? []) {
          counts.set(compId, (counts.get(compId) ?? 0) + weight);
        }
      }
    };

    for (const u of itemHolders) {
      const weight = u.is_carry ? 1.5 : 1;
      addFromItems(u.best_items, weight);
    }

    if (counts.size < 4) {
      for (const u of itemHolders) {
        addFromItems(u.alt_items ?? [], 0.6);
      }
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id);
  }, [expanded, data, itemHolders]);

  const handleCopySummary = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const unitList = rosterUnits
      .map((u) => {
        const name = data?.champions[u.unit_id]?.name ?? u.unit_id;
        const items = u.best_items
          .map((id) => resolveItem(id, data?.items)?.name ?? id)
          .join(", ");
        return items ? `${name} (${items})` : name;
      })
      .join(" | ");

    const summary = `[K-Tactics • Tier ${comp.tier}] ${comp.name} — AVP: ${Number(
      comp.avg_placement
    ).toFixed(2)} | Top4: ${Number(comp.top4_rate).toFixed(
      1
    )}% | Win: ${Number(comp.win_rate).toFixed(1)}%\nPeças: ${unitList}`;

    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const carryChamp = mainCarry ? data?.champions[mainCarry.unit_id] : null;
  const carryCost = carryChamp?.cost ?? 1;
  const carrySpinClass = getCostSpinClass(carryCost, true);
  const carryGlowClass = getCostGlowClass(carryCost);
  const mainTraitInfo = comp.core_traits[0]
    ? data?.traits[comp.core_traits[0].trait_id]
    : null;

  const matchScore = pivot?.matchScore ?? 0;

  const gameplan = useMemo(() => {
    if (!expanded || !data) return null;
    return buildCompGameplan(
      comp,
      data,
      pivot,
      earlyUnits.map((u) => u.unit_id),
      flexUnits.map((u) => u.unit_id)
    );
  }, [expanded, data, comp, pivot, earlyUnits, flexUnits]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      ref={cardRef}
      className={`rounded-xl border bg-[#131420] transition-all ${
        expanded
          ? "border-[#8B5CF6]/45 shadow-lg shadow-[#8B5CF6]/10"
          : hasHandFilters && matchScore > 0
          ? "border-[#8B5CF6]/50 ring-1 ring-[#8B5CF6]/25 hover:bg-[#191B2B]"
          : dimmed
          ? "opacity-50 border-white/[0.06] hover:opacity-85 hover:bg-[#191B2B]"
          : "border-white/[0.08] hover:border-[#8B5CF6]/30 hover:bg-[#191B2B]"
      }`}
    >
      {/* Estado Fechado (Cabeçalho clicável estilo TFTAcademy) */}
      <div
        onClick={onToggleExpand}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="cursor-pointer p-4"
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          {/* Esquerda: Tier + Nome + Traits */}
          <div className="flex items-start gap-3 xl:min-w-[260px] xl:max-w-[300px]">
            <TierBadge tier={comp.tier} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold leading-snug text-[#F4F4F8]">
                  {comp.name}
                </h3>
                {hasHandFilters && pivot && matchScore > 0 && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                      matchScore >= 70
                        ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                        : matchScore >= 40
                        ? "border-[#8B5CF6]/50 bg-[#8B5CF6]/20 text-[#C4B5FD]"
                        : "border-white/[0.12] bg-white/[0.05] text-[#9CA3AF]"
                    }`}
                  >
                    {matchScore}% Match
                  </span>
                )}
              </div>

              {/* Pílulas compactas de Holder e Slam (ocultas quando expandido para evitar duplicação com o plano detalhado) */}
              {!expanded && hasHandFilters && pivot?.bestItemHolder && (() => {
                const craftOverride = pivot.craftableNow.find(
                  (c) => c.holderId
                );
                const hId =
                  craftOverride?.holderId ??
                  pivot.userHolderMatch?.championId ??
                  pivot.bestItemHolder.championId;
                const cId =
                  craftOverride?.targetCarryId ??
                  pivot.bestItemHolder.targetCarryId;
                const hChamp = data?.champions[hId];
                const cChamp = data?.champions[cId];
                const isDirect = Boolean(craftOverride?.isDirectEquip);

                return (
                  <div
                    className={`mt-1.5 inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] ${
                      pivot.userHolderMatch
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                        : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF]"
                    }`}
                  >
                    <span className="font-semibold">
                      {isDirect
                        ? "Equipar:"
                        : pivot.userHolderMatch && !craftOverride
                        ? `${pivot.userHolderMatch.role}:`
                        : "Holder:"}
                    </span>
                    <ChampionTooltip unitId={hId}>
                      <div
                        className={`h-5 w-5 rounded ${getCostFrameClass(
                          hChamp?.cost ?? 1
                        )}`}
                      >
                        <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                          {hChamp?.icon && (
                            <img
                              src={hChamp.icon}
                              alt={hChamp.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                      </div>
                    </ChampionTooltip>
                    {!isDirect && (
                      <>
                        <span className="text-[#6B7280]">→</span>
                        <ChampionTooltip unitId={cId}>
                          <div
                            className={`h-5 w-5 rounded ${getCostFrameClass(
                              cChamp?.cost ?? 4
                            )}`}
                          >
                            <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                              {cChamp?.icon && (
                                <img
                                  src={cChamp.icon}
                                  alt={cChamp.name}
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                          </div>
                        </ChampionTooltip>
                      </>
                    )}
                  </div>
                );
              })()}

              {!expanded && hasHandFilters && pivot && pivot.craftableNow.length > 0 && (
                <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200">
                  <span className="font-semibold">Slam agora:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {pivot.craftableNow.slice(0, 3).map((cItem, idx) => {
                      const itemName =
                        resolveItem(cItem.itemId, data?.items)?.name ??
                        cItem.itemId;
                      const carryChampTarget =
                        data?.champions[cItem.targetCarryId];
                      const carryName =
                        carryChampTarget?.name ?? cItem.targetCarryId;
                      return (
                        <div
                          key={`${cItem.itemId}-pill-${idx}`}
                          title={`${itemName} → ${carryName}`}
                          className="flex items-center gap-1 rounded bg-[#0A0A10]/70 px-1 py-0.5"
                        >
                          <ItemIconWithTooltip itemId={cItem.itemId} size={15} />
                          <span className="text-[10px] text-[#6B7280]">→</span>
                          <ChampionTooltip unitId={cItem.targetCarryId}>
                            <div
                              className={`h-4 w-4 rounded ${getCostFrameClass(
                                carryChampTarget?.cost ?? 4
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[2px] bg-[#0A0A10]">
                                {carryChampTarget?.icon && (
                                  <img
                                    src={carryChampTarget.icon}
                                    alt={carryName}
                                    className="h-full w-full object-cover"
                                  />
                                )}
                              </div>
                            </div>
                          </ChampionTooltip>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {comp.core_traits.slice(0, 4).map((tr) => {
                  const traitInfo = data?.traits[tr.trait_id];
                  return (
                    <span
                      key={tr.trait_id}
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF]"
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

          {/* Centro: Fileira de Campeões */}
          <div className="flex flex-wrap items-start gap-2 xl:flex-1 xl:flex-nowrap xl:justify-center">
            {rosterUnits.map((u) => (
              <UnitAvatar
                key={u.unit_id}
                unitId={u.unit_id}
                avgTier={u.avg_tier}
                isCarry={u.is_carry}
                items={u.best_items}
                tooltipItems={u.best_items}
                size="md"
              />
            ))}
          </div>

          {/* Direita: Métricas + Chevron */}
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3 xl:border-t-0 xl:pt-0">
            <div className="grid grid-cols-4 gap-4 text-center sm:gap-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  AVP
                </p>
                <p
                  className={`text-sm font-extrabold ${getAvpTextClass(
                    Number(comp.avg_placement)
                  )}`}
                >
                  {Number(comp.avg_placement).toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Top 4%
                </p>
                <p className="text-sm font-bold text-[#F4F4F8]">
                  {Number(comp.top4_rate).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Win%
                </p>
                <p className="text-sm font-bold text-[#C4B5FD]">
                  {Number(comp.win_rate).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Jogos
                </p>
                <div className="flex items-center justify-center gap-1">
                  <p className="text-sm font-semibold text-[#9CA3AF]">
                    {comp.games_played}
                  </p>
                  {comp.games_played < 100 && (
                    <span
                      title="Menos de 100 jogos registrados nesta região — os números podem variar"
                      className="rounded border border-amber-500/35 bg-amber-500/10 px-1 py-0.5 text-[9px] font-bold text-amber-300"
                    >
                      Amostra baixa
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite();
                  }}
                  title={
                    isFavorite
                      ? "Remover dos favoritos"
                      : "Favoritar composição"
                  }
                  aria-label={
                    isFavorite
                      ? "Remover dos favoritos"
                      : "Favoritar composição"
                  }
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    isFavorite
                      ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                      : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-amber-400/40 hover:text-amber-300"
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${isFavorite ? "fill-amber-300" : ""}`}
                  />
                </button>
              )}

              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  expanded
                    ? "border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-[#C4B5FD]"
                    : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF]"
                }`}
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    expanded ? "rotate-180" : ""
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Estado Expandido: Bento Grid 12 Colunas estilo TFTAcademy */}
      {expanded && (
        <div className="rounded-b-xl border-t border-white/[0.08] bg-[#0D0E17] p-4 sm:p-5">
          {/* Faixa dedicada do Assistente quando há filtros ativos na barra "Na Mão" */}
          {hasHandFilters && pivot && (
            <div className="mb-4 rounded-xl border border-[#8B5CF6]/40 bg-[#18142B]/80 p-3.5 sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#A78BFA]" />
                  <h5 className="text-xs font-bold uppercase tracking-wider text-[#C4B5FD]">
                    Seu Plano com a Mão Atual
                  </h5>
                </div>
                {pivot.matchScore > 0 && (
                  <span className="rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#C4B5FD]">
                    {pivot.matchScore}% Match
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {/* 1. Montar Agora */}
                <div className="rounded-lg border border-white/[0.08] bg-[#0A0A10]/85 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <Hammer className="h-3.5 w-3.5" />
                    <span>Montar Agora</span>
                  </div>
                  {pivot.craftableNow.length > 0 ? (
                    <div className="space-y-1.5">
                      {pivot.craftableNow.slice(0, 4).map((cItem, idx) => {
                        const holderChamp = cItem.holderId
                          ? data?.champions[cItem.holderId]
                          : null;
                        const carryChampTarget =
                          data?.champions[cItem.targetCarryId];
                        const itemInfo = resolveItem(cItem.itemId, data?.items);
                        const itemName =
                          itemInfo?.name ??
                          cItem.itemId.replace(/^DA_|^TFT\d*_Item_/gi, "");
                        return (
                          <div
                            key={`${cItem.itemId}-craft-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#131420] px-2 py-1"
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <ItemIconWithTooltip
                                itemId={cItem.itemId}
                                size={20}
                              />
                              <span className="truncate text-xs font-medium text-[#F4F4F8]">
                                {itemName}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-bold ${
                                  cItem.isBiS
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-white/[0.06] text-[#9CA3AF]"
                                }`}
                              >
                                {cItem.isBiS ? "BiS" : "Subst."}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1 text-[10px] text-[#9CA3AF]">
                              {cItem.isDirectEquip ? (
                                <>
                                  <span>Equipar em</span>
                                  <ChampionTooltip unitId={cItem.targetCarryId}>
                                    <div
                                      className={`h-5 w-5 rounded ${getCostFrameClass(
                                        carryChampTarget?.cost ?? 1
                                      )}`}
                                    >
                                      <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                                        {carryChampTarget?.icon && (
                                          <img
                                            src={carryChampTarget.icon}
                                            alt={carryChampTarget.name}
                                            className="h-full w-full object-cover"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </ChampionTooltip>
                                </>
                              ) : cItem.holderId ? (
                                <>
                                  <ChampionTooltip unitId={cItem.holderId}>
                                    <div
                                      className={`h-5 w-5 rounded ${getCostFrameClass(
                                        holderChamp?.cost ?? 1
                                      )}`}
                                    >
                                      <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                                        {holderChamp?.icon && (
                                          <img
                                            src={holderChamp.icon}
                                            alt={holderChamp.name}
                                            className="h-full w-full object-cover"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </ChampionTooltip>
                                  <span className="text-[#6B7280]">→</span>
                                  <ChampionTooltip unitId={cItem.targetCarryId}>
                                    <div
                                      className={`h-5 w-5 rounded ${getCostFrameClass(
                                        carryChampTarget?.cost ?? 4
                                      )}`}
                                    >
                                      <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                                        {carryChampTarget?.icon && (
                                          <img
                                            src={carryChampTarget.icon}
                                            alt={carryChampTarget.name}
                                            className="h-full w-full object-cover"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </ChampionTooltip>
                                </>
                              ) : (
                                <>
                                  <span>Para</span>
                                  <ChampionTooltip unitId={cItem.targetCarryId}>
                                    <div
                                      className={`h-5 w-5 rounded ${getCostFrameClass(
                                        carryChampTarget?.cost ?? 4
                                      )}`}
                                    >
                                      <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#0A0A10]">
                                        {carryChampTarget?.icon && (
                                          <img
                                            src={carryChampTarget.icon}
                                            alt={carryChampTarget.name}
                                            className="h-full w-full object-cover"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </ChampionTooltip>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Nenhum item completo fechado ainda com os componentes atuais.
                    </p>
                  )}
                </div>

                {/* 2. Falta 1 Componente */}
                <div className="rounded-lg border border-white/[0.08] bg-[#0A0A10]/85 p-3">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Falta 1 Componente
                  </div>
                  {pivot.almostCraftable.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {pivot.almostCraftable.map((aItem, idx) => {
                        const targetChamp = data?.champions[aItem.targetCarryId];
                        return (
                          <div
                            key={`${aItem.itemId}-almost-${idx}`}
                            title={`Para ${targetChamp?.name ?? aItem.targetCarryId}`}
                            className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#131420] px-2 py-1"
                          >
                            <ItemIconWithTooltip
                              itemId={aItem.itemId}
                              size={20}
                            />
                            <span className="text-[10px] text-[#9CA3AF]">
                              falta
                            </span>
                            <ItemIconWithTooltip
                              itemId={aItem.missingComponentId}
                              size={18}
                            />
                            <ChampionTooltip unitId={aItem.targetCarryId}>
                              <div
                                className={`ml-0.5 h-4 w-4 rounded ${getCostFrameClass(
                                  targetChamp?.cost ?? 4
                                )}`}
                              >
                                <div className="h-full w-full overflow-hidden rounded-[2px] bg-[#0A0A10]">
                                  {targetChamp?.icon && (
                                    <img
                                      src={targetChamp.icon}
                                      alt={targetChamp.name}
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                </div>
                              </div>
                            </ChampionTooltip>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Selecione componentes para ver receitas a 1 peça de fechar.
                    </p>
                  )}
                </div>

                {/* 3. Próximas Peças */}
                <div className="rounded-lg border border-white/[0.08] bg-[#0A0A10]/85 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                    <span>Próximas Peças</span>
                    {pivot.unitProgress && (
                      <span className="text-[10px] font-semibold text-emerald-300">
                        {pivot.unitProgress.ownedCoreCount}/
                        {pivot.unitProgress.totalCoreCount} na mão
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {pivot.unitProgress?.ownedUnitIds.slice(0, 3).map((uid) => {
                      const champ = data?.champions[uid];
                      return (
                        <div
                          key={`${uid}-owned`}
                          className="relative"
                          title={`${champ?.name ?? uid} (já na mão)`}
                        >
                          <ChampionTooltip unitId={uid}>
                            <div
                              className={`h-7 w-7 rounded ${getCostFrameClass(
                                champ?.cost ?? 1
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#131420]">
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
                          <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-[9px] text-slate-950">
                            ✓
                          </span>
                        </div>
                      );
                    })}
                    {(
                      pivot.unitProgress?.missingKeyUnits ??
                      rosterUnits
                        .filter((u) => u.is_carry || u.best_items.length > 0)
                        .slice(0, 3)
                        .map((u) => u.unit_id)
                    ).map((uid) => {
                      const champ = data?.champions[uid];
                      return (
                        <div
                          key={`${uid}-next`}
                          title={`Buscar: ${champ?.name ?? uid}`}
                        >
                          <ChampionTooltip unitId={uid}>
                            <div
                              className={`h-7 w-7 rounded opacity-90 ${getCostFrameClass(
                                champ?.cost ?? 1
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#131420]">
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
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* COLUNA ESQUERDA: Hero Card + Augments */}
            <div className="flex flex-col gap-4 lg:col-span-4 xl:col-span-3">
              {/* 1. Hero Card da Comp */}
              <div className="relative flex flex-col items-center rounded-xl border border-[#8B5CF6]/25 bg-gradient-to-b from-[#1B1630] to-[#131420] p-4 text-center">
                <div className="mb-2 flex w-full items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TierBadge tier={comp.tier} size="sm" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C4B5FD]">
                      {comp.tier} TIER
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#9CA3AF]">
                    {comp.games_played} jogos
                  </span>
                </div>

                {/* Hexágono grande (~112px) do Carry Principal com 3 camadas (glow externo + borda girando + imagem) */}
                {mainCarry && (
                  <div className={`relative my-2 h-28 w-28 ${carryGlowClass}`}>
                    <ChampionTooltip
                      unitId={mainCarry.unit_id}
                      fallbackItems={mainCarry.best_items}
                    >
                      <div
                        className={`tft-hex h-28 w-28 !p-[4px] ${carrySpinClass}`}
                      >
                        <div className="tft-hex h-full w-full overflow-hidden bg-[#0A0A10]">
                          {carryChamp?.icon ? (
                            <img
                              src={carryChamp.icon}
                              alt={carryChamp.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-lg font-bold text-[#9CA3AF]">
                              {comp.name.slice(0, 2)}
                            </span>
                          )}
                        </div>
                      </div>
                    </ChampionTooltip>

                    {mainTraitInfo?.icon && (
                      <div
                        title={mainTraitInfo.name}
                        className="absolute -right-1 bottom-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#8B5CF6]/50 bg-[#0A0A10] p-1.5 shadow-lg"
                      >
                        <img
                          src={mainTraitInfo.icon}
                          alt={mainTraitInfo.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                <h4 className="mt-1 text-lg font-extrabold tracking-tight text-[#F4F4F8]">
                  {comp.name}
                </h4>
                <p className="mt-0.5 text-[11px] font-bold uppercase tracking-widest text-[#A78BFA]">
                  {augmentRec?.playstyle ?? "META"}
                </p>

                {/* Pílulas compactas das traits ativas */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {comp.core_traits.slice(0, 5).map((tr) => {
                    const traitInfo = data?.traits[tr.trait_id];
                    return (
                      <span
                        key={tr.trait_id}
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A10]/90 px-2 py-0.5 text-[11px] font-medium text-[#D1D5DB]"
                      >
                        {traitInfo?.icon && (
                          <img
                            src={traitInfo.icon}
                            alt={traitInfo.name}
                            className="h-3 w-3 object-contain"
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

              {/* 2. Card de Augments 4x2 */}
              {augmentRec && (
                <AugmentsCard
                  augments={augmentRec.recommendedAugments}
                  priorities={augmentRec.priorities}
                />
              )}
            </div>

            {/* COLUNA DIREITA: 3 Faixas Verticais */}
            <div className="flex flex-col gap-3 lg:col-span-8 xl:col-span-9">
              {/* Faixa Superior: Roster Completo da Comp em Hexágonos */}
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#F4F4F8]">
                      {comp.name}
                    </h4>
                    <span className="text-xs text-[#9CA3AF]">
                      • Roster Completo
                    </span>
                  </div>

                  {/* Botões de ação compactos */}
                  <div className="flex items-center gap-1.5">
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={onToggleFavorite}
                        title={
                          isFavorite
                            ? "Remover dos favoritos"
                            : "Favoritar composição"
                        }
                        aria-label={
                          isFavorite
                            ? "Remover dos favoritos"
                            : "Favoritar composição"
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          isFavorite
                            ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                            : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-amber-400/40 hover:text-amber-300"
                        }`}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFavorite ? "fill-amber-300" : ""
                          }`}
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      title="Copiar link"
                      aria-label="Copiar link da composição"
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2 text-[#9CA3AF] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
                    >
                      {linkCopied ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-400" />
                          <span className="text-[11px] font-semibold text-emerald-400">
                            Link copiado!
                          </span>
                        </>
                      ) : (
                        <Link2 className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      title="Copiar Resumo"
                      aria-label="Copiar resumo da composição"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBoardResetSignal((n) => n + 1);
                        onBoardChange?.(null);
                      }}
                      title="Resetar Tabuleiro"
                      aria-label="Resetar tabuleiro"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleExpand}
                      title="Fechar"
                      aria-label="Fechar card da composição"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:border-rose-500/45 hover:text-rose-300 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Fileira de Campeões Hexagonais com 3 camadas (glow externo + borda girando + imagem) */}
                <div className="flex flex-wrap items-start justify-center gap-4 py-1 sm:justify-start">
                  {rosterUnits.map((u) => {
                    const champ = data?.champions[u.unit_id];
                    const cost = champ?.cost ?? 1;
                    const spinClass = getCostSpinClass(cost, false);
                    const glowClass = getCostGlowClass(cost);
                    const name =
                      champ?.name ??
                      u.unit_id.replace(/^DA_|^TFT\d+_/gi, "");
                    const isThreeStar = u.avg_tier >= 2.55;

                    return (
                      <div
                        key={u.unit_id}
                        className="flex flex-col items-center gap-1"
                      >
                        <div className="relative pb-2">
                          {isThreeStar && (
                            <span className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 rounded bg-gradient-to-r from-amber-400 to-yellow-300 px-1 text-[9px] font-extrabold leading-tight text-slate-950 shadow">
                              ★★★
                            </span>
                          )}

                          <div className={`h-14 w-14 ${glowClass}`}>
                            <ChampionTooltip
                              unitId={u.unit_id}
                              fallbackItems={u.best_items}
                            >
                              <div
                                className={`tft-hex h-14 w-14 !p-[2.5px] ${spinClass}`}
                              >
                                <div className="tft-hex h-full w-full overflow-hidden bg-[#0A0A10]">
                                  {champ?.icon ? (
                                    <img
                                      src={champ.icon}
                                      alt={name}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-xs font-bold text-[#9CA3AF]">
                                      {name.slice(0, 2)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </ChampionTooltip>
                          </div>

                          {/* 3 itens BiS sobrepostos na base apenas nos item holders */}
                          {u.best_items.length > 0 && (
                            <div className="absolute -bottom-0.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded bg-[#0A0A10]/90 p-0.5 shadow">
                              {u.best_items.slice(0, 3).map((itemId, idx) => (
                                <ItemIconWithTooltip
                                  key={`${itemId}-${idx}`}
                                  itemId={itemId}
                                  size={16}
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <span className="max-w-[60px] truncate text-[11px] font-medium text-[#D1D5DB]">
                          {name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Faixa Intermediária: 3 Mini-Cards lado a lado */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {/* 1. Início de Jogo (destacando o Item Holder inicial da comp) */}
                <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-3.5">
                  <h5 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    Início de Jogo
                  </h5>

                  {bestHolder && (
                    <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#8B5CF6]/30 bg-[#0A0A10] p-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <MiniHexUnit
                          unit={{
                            unit_id: bestHolder.championId,
                            frequency: 0,
                            avg_tier: 1,
                            is_carry: false,
                            best_items: bestHolder.sharedItems,
                            alt_items: [],
                          }}
                        />
                        <div className="min-w-0">
                          <span className="inline-block rounded bg-[#8B5CF6]/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#C4B5FD]">
                            HOLDER → {data?.champions[bestHolder.targetCarryId]?.name ?? "Carry"}
                          </span>
                          <p className="mt-0.5 truncate text-[10px] text-[#9CA3AF]">
                            {bestHolder.reason}
                          </p>
                        </div>
                      </div>

                      {bestHolder.sharedItems.length > 0 && (
                        <div className="flex shrink-0 items-center gap-1">
                          {bestHolder.sharedItems.slice(0, 3).map((itemId, idx) => (
                            <ItemIconWithTooltip
                              key={`${itemId}-h-${idx}`}
                              itemId={itemId}
                              size={18}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {earlyUnits.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                      {earlyUnits
                        .filter((u) => u.unit_id !== bestHolder?.championId)
                        .slice(0, 3)
                        .map((u) => (
                          <MiniHexUnit key={u.unit_id} unit={u} />
                        ))}
                    </div>
                  ) : (
                    !bestHolder && (
                      <p className="text-xs text-[#6B7280]">
                        Transição flex até o nível 8.
                      </p>
                    )
                  )}
                </div>

                {/* 2. Prioridade de Itens (Componentes básicos) */}
                <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-3.5">
                  <h5 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    Prioridade de Itens
                  </h5>
                  {componentPriority.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {componentPriority.map((compId, idx) => (
                        <React.Fragment key={`${compId}-${idx}`}>
                          {idx > 0 && (
                            <span className="text-xs text-[#6B7280]">▸</span>
                          )}
                          <ItemIconWithTooltip itemId={compId} size={28} />
                        </React.Fragment>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Componentes flexíveis.
                    </p>
                  )}
                </div>

                {/* 3. Unidades Flex */}
                <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-3.5">
                  <h5 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    Unidades Flex
                  </h5>
                  {flexUnits.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                      {flexUnits.map((u) => (
                        <MiniHexUnit key={u.unit_id} unit={u} />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Sem variações flex relevantes.
                    </p>
                  )}
                </div>
              </div>

              {/* Melhorias de Fim de Jogo (Capstones custo 6-7 dentro do cluster) */}
              {(comp.late_game_upgrades?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-[#8B5CF6]/25 bg-[#131420] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD]">
                      Melhorias de Fim de Jogo
                    </h5>
                    <span className="text-[10px] text-[#9CA3AF]">
                      Resultado de quem chegou com…
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    {(comp.late_game_upgrades ?? []).map((up) => {
                      const upChamp = data?.champions[up.character_id];
                      const upCost = upChamp?.cost ?? 6;
                      const upName =
                        upChamp?.name ??
                        up.character_id.replace(/^DA_|^TFT\d+_/gi, "");
                      const deltaText =
                        up.delta < 0
                          ? up.delta.toFixed(2)
                          : up.delta > 0
                          ? `+${up.delta.toFixed(2)}`
                          : "0.00";
                      const deltaCls =
                        up.delta < 0
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : up.delta > 0
                          ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                          : "border-white/[0.1] bg-white/[0.05] text-[#9CA3AF]";

                      return (
                        <Link
                          key={up.character_id}
                          href={`/champions/${encodeURIComponent(
                            up.character_id
                          )}?region=${encodeURIComponent(comp.platform)}`}
                          className="group flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0A0A10] px-2.5 py-2 hover:border-[#8B5CF6]/45 hover:bg-[#191B2B] transition-colors"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <ChampionTooltip unitId={up.character_id}>
                              <div
                                className={`h-8 w-8 shrink-0 rounded-md ${getCostFrameClass(
                                  upCost
                                )}`}
                              >
                                <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#131420]">
                                  {upChamp?.icon && (
                                    <img
                                      src={upChamp.icon}
                                      alt={upName}
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                </div>
                              </div>
                            </ChampionTooltip>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-[#F4F4F8] group-hover:text-[#C4B5FD]">
                                Com {upName}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 text-[10px] text-[#9CA3AF]">
                                <span>
                                  AVP{" "}
                                  <strong className={getAvpTextClass(up.avg_placement)}>
                                    {Number(up.avg_placement).toFixed(2)}
                                  </strong>{" "}
                                  • {up.games} jogos
                                </span>
                                {up.games < 30 && (
                                  <span
                                    title="Menos de 30 jogos registrados — os números podem variar"
                                    className="rounded border border-amber-500/35 bg-amber-500/10 px-1 py-0.5 text-[9px] font-semibold text-amber-300"
                                  >
                                    Amostra baixa
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${deltaCls}`}
                          >
                            {deltaText}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Faixa Inferior: Posicionamento (9 col) + Alt Builds (3 col) */}
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                <div className="xl:col-span-9">
                  <HexBoard
                    units={rosterUnits}
                    resetSignal={boardResetSignal}
                    initialBoardParam={initialBoardParam}
                    onBoardChange={onBoardChange}
                  />
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-3.5 xl:col-span-3">
                  <h5 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    Builds Alternativas
                  </h5>
                  {itemHolders.length > 0 ? (
                    <div className="space-y-3">
                      {itemHolders.map((u) => {
                        const champ = data?.champions[u.unit_id];
                        const cost = champ?.cost ?? 1;
                        const frameClass = getCostFrameClass(cost);
                        const name =
                          champ?.name ??
                          u.unit_id.replace(/^DA_|^TFT\d+_/gi, "");
                        const alts =
                          u.alt_items && u.alt_items.length > 0
                            ? u.alt_items
                            : u.best_items;

                        return (
                          <div
                            key={u.unit_id}
                            className="flex flex-col items-center rounded-lg border border-white/[0.06] bg-[#0A0A10] p-2.5 text-center"
                          >
                            <ChampionTooltip
                              unitId={u.unit_id}
                              fallbackItems={u.best_items}
                            >
                              <div className={`tft-hex h-10 w-10 ${frameClass}`}>
                                <div className="tft-hex relative z-10 h-full w-full overflow-hidden bg-[#0A0A10]">
                                  {champ?.icon && (
                                    <img
                                      src={champ.icon}
                                      alt={name}
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                </div>
                              </div>
                            </ChampionTooltip>
                            <span className="mt-1 truncate text-[11px] font-semibold text-[#F4F4F8]">
                              {name}
                            </span>
                            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                              {alts.slice(0, 3).map((itemId, idx) => (
                                <ItemIconWithTooltip
                                  key={`${itemId}-alt-${idx}`}
                                  itemId={itemId}
                                  size={20}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">
                      Sem builds alternativas.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Plano de Jogo por Fase (Início, Meio e Final) */}
          {gameplan && (
            <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#131420] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Plano de Jogo por Fase
                </h5>
                <span className="rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#C4B5FD]">
                  Curva: {gameplan.curve}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {[gameplan.early, gameplan.mid, gameplan.late].map((phase) => (
                  <div
                    key={phase.stageLabel}
                    className="flex flex-col justify-between rounded-lg border border-white/[0.06] bg-[#0A0A10] p-3"
                  >
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#A78BFA]">
                        {phase.stageLabel}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-[#F4F4F8]">
                        {phase.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#9CA3AF]">
                        {phase.tip}
                      </p>
                    </div>

                    {(phase.unitIds.length > 0 || phase.highlightItemId) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2">
                        {phase.unitIds.map((uid) => {
                          const champ = data?.champions[uid];
                          return (
                            <ChampionTooltip
                              key={`${phase.stageLabel}-${uid}`}
                              unitId={uid}
                            >
                              <div
                                className={`h-6 w-6 rounded ${getCostFrameClass(
                                  champ?.cost ?? 1
                                )}`}
                              >
                                <div className="h-full w-full overflow-hidden rounded-[3px] bg-[#131420]">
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
                          );
                        })}
                        {phase.highlightItemId && (
                          <div className="ml-auto flex items-center gap-1 rounded border border-white/[0.08] bg-[#131420] px-1.5 py-0.5">
                            <span className="text-[10px] text-[#9CA3AF]">
                              1º Item:
                            </span>
                            <ItemIconWithTooltip
                              itemId={phase.highlightItemId}
                              size={18}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
