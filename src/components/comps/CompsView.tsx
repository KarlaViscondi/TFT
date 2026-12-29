"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw, Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { normalizeText, resolveItem } from "@/lib/cdragon/assets";
import { PLATFORMS } from "@/lib/riot/regions";
import {
  evaluateCompPivot,
  type PivotMatchResult,
} from "@/lib/tft/pivotMatcher";
import type { CompStatsRow, TierRank } from "@/types/tft";
import { HandBuilderBar } from "./HandBuilderBar";
import { CompCard } from "./CompCard";

const TIERS: Array<"ALL" | TierRank> = ["ALL", "S", "A", "B", "C"];

export function CompsView() {
  const { data: cdragon, unitBestItems } = useCDragon();
  const [comps, setComps] = useState<CompStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("global");
  const [tier, setTier] = useState<"ALL" | TierRank>("ALL");
  const [sort, setSort] = useState<"meta" | "avp" | "top4" | "win" | "games">(
    "meta"
  );
  const [selectedComponents, setSelectedComponents] = useState<
    Record<string, number>
  >({});
  const [selectedEarlyUnits, setSelectedEarlyUnits] = useState<string[]>([]);
  const [sortByMatch, setSortByMatch] = useState(true);
  const [expandedCompKey, setExpandedCompKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ platform, sort });
        if (tier !== "ALL") params.set("tier", tier);

        const res = await fetch(`/api/comps?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) setComps(json.comps ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar composições."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [platform, tier, sort]);

  const handleToggleComponent = (apiName: string) => {
    setSelectedComponents((prev) => {
      const current = prev[apiName] ?? 0;
      const nextCount = current >= 2 ? 0 : current + 1;
      const next = { ...prev };
      if (nextCount === 0) {
        delete next[apiName];
      } else {
        next[apiName] = nextCount;
        setSortByMatch(true);
      }
      return next;
    });
  };

  const handleToggleEarlyUnit = (apiName: string) => {
    setSelectedEarlyUnits((prev) => {
      if (prev.includes(apiName)) {
        return prev.filter((id) => id !== apiName);
      }
      if (prev.length >= 5) return prev;
      setSortByMatch(true);
      return [...prev, apiName];
    });
  };

  const handleClearAll = () => {
    setSelectedComponents({});
    setSelectedEarlyUnits([]);
  };

  const hasHandFilters =
    Object.values(selectedComponents).some((c) => c > 0) ||
    selectedEarlyUnits.length > 0;

  const filteredComps = useMemo(() => {
    const q = normalizeText(search.trim());

    return comps
      .map((comp) => {
        if (q) {
          const matchesName = normalizeText(comp.name).includes(q);
          const matchesUnit = comp.core_units.some((u) => {
            const champName = cdragon?.champions[u.unit_id]?.name ?? "";
            return (
              normalizeText(u.unit_id).includes(q) ||
              normalizeText(champName).includes(q)
            );
          });
          const matchesTrait = comp.core_traits.some((t) => {
            const traitName = cdragon?.traits[t.trait_id]?.name ?? "";
            return (
              normalizeText(t.trait_id).includes(q) ||
              normalizeText(traitName).includes(q)
            );
          });
          const matchesItem = comp.core_units.some((u) =>
            u.best_items.some((itemId) => {
              const itemName = resolveItem(itemId, cdragon?.items)?.name ?? "";
              return (
                normalizeText(itemId).includes(q) ||
                normalizeText(itemName).includes(q)
              );
            })
          );

          if (!matchesName && !matchesUnit && !matchesTrait && !matchesItem) {
            return null;
          }
        }

        const pivot: PivotMatchResult | null =
          hasHandFilters && cdragon
            ? evaluateCompPivot(
                comp,
                selectedComponents,
                selectedEarlyUnits,
                unitBestItems,
                cdragon
              )
            : null;

        return { comp, pivot };
      })
      .filter(
        (x): x is { comp: CompStatsRow; pivot: PivotMatchResult | null } =>
          x !== null
      )
      .sort((a, b) => {
        if (hasHandFilters && sortByMatch && a.pivot && b.pivot) {
          if (b.pivot.matchScore !== a.pivot.matchScore) {
            return b.pivot.matchScore - a.pivot.matchScore;
          }
        }
        return 0;
      });
  }, [
    comps,
    search,
    selectedComponents,
    selectedEarlyUnits,
    hasHandFilters,
    sortByMatch,
    cdragon,
    unitBestItems,
  ]);

  return (
    <div className="space-y-4">
      {/* Barra de controles */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar comp, campeão, trait ou item..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="global">Global (Todas)</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
            {TIERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTier(t)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  tier === t
                    ? "bg-[#8B5CF6] text-white shadow-sm shadow-[#8B5CF6]/30"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {t === "ALL" ? "Todos" : t}
              </button>
            ))}
          </div>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as "meta" | "avp" | "top4" | "win" | "games"
              )
            }
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="meta">Ordenar: Tier / Meta</option>
            <option value="avp">Ordenar: Menor AVP</option>
            <option value="games">Ordenar: Mais Jogadas</option>
            <option value="top4">Ordenar: Maior Top 4%</option>
            <option value="win">Ordenar: Maior Win%</option>
          </select>
        </div>
      </div>

      {/* Assistente de Abertura / Pivot (Componentes + Campeões Custo 1-3) */}
      <HandBuilderBar
        selectedComponents={selectedComponents}
        selectedEarlyUnits={selectedEarlyUnits}
        sortByMatch={sortByMatch}
        onToggleComponent={handleToggleComponent}
        onToggleEarlyUnit={handleToggleEarlyUnit}
        onToggleSortByMatch={setSortByMatch}
        onClearAll={handleClearAll}
      />

      {/* Lista de Comps */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          <p className="font-semibold">Erro ao carregar composições</p>
          <p className="mt-1 text-rose-300/80">{error}</p>
        </div>
      ) : filteredComps.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center">
          <p className="text-base font-semibold text-[#F4F4F8]">
            Nenhuma composição encontrada
          </p>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            {comps.length === 0
              ? "Ainda não há partidas sincronizadas para esta região. Use a aba Sync para coletar dados da Riot API."
              : "Tente ajustar os filtros de busca ou tier."}
          </p>
          {comps.length === 0 && (
            <Link
              href="/sync"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-bold text-white hover:bg-[#A78BFA] transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Ir para Painel de Sync
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredComps.map(({ comp, pivot }) => {
            const key = `${comp.comp_key}-${comp.platform}`;
            const isExpanded = expandedCompKey === key;
            return (
              <CompCard
                key={key}
                comp={comp}
                expanded={isExpanded}
                hasHandFilters={hasHandFilters}
                pivot={pivot}
                dimmed={hasHandFilters && (pivot?.matchScore ?? 0) === 0}
                onToggleExpand={() =>
                  setExpandedCompKey((prev) => (prev === key ? null : key))
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
